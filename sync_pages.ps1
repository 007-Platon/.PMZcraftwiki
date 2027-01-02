# PMZ Craft Wiki - Obsidian Pages & Skins Sync
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$pagesDir = Join-Path $PSScriptRoot "pages"
$skinsDir = Join-Path $PSScriptRoot "images\skins"
$outputJs = Join-Path $PSScriptRoot "pages_data.js"

if (-not (Test-Path $skinsDir)) {
    New-Item -ItemType Directory -Path $skinsDir -Force | Out-Null
}

function Unquote-YamlValue {
    param([string]$Val)
    if ($null -eq $Val) { return "" }
    $s = $Val.Trim()
    if ($s.Length -ge 2) {
        if ($s.StartsWith('"') -and $s.EndsWith('"')) {
            $inner = $s.Substring(1, $s.Length - 2)
            $inner = $inner -replace '\\"', '"'
            $inner = $inner -replace '\\\\', '\'
            return $inner
        }
        if ($s.StartsWith("'") -and $s.EndsWith("'")) {
            $inner = $s.Substring(1, $s.Length - 2)
            $inner = $inner -replace "''", "'"
            return $inner
        }
    }
    return $s
}

function Test-IsValidPng {
    param([byte[]]$Bytes)
    if ($null -eq $Bytes -or $Bytes.Length -lt 24) { return $false }
    return ($Bytes[0] -eq 0x89 -and $Bytes[1] -eq 0x50 -and $Bytes[2] -eq 0x4E -and $Bytes[3] -eq 0x47)
}

function Download-MinecraftSkin {
    param(
        [string]$Nick,
        [string]$TargetPath
    )
    if ([string]::IsNullOrWhiteSpace($Nick)) { return $false }
    $encodedNick = [System.Uri]::EscapeDataString($Nick.Trim())
    $urls = @(
        "https://mc-heads.net/skin/$encodedNick",
        "https://minotar.net/skin/$encodedNick"
    )
    foreach ($url in $urls) {
        try {
            $req = [System.Net.HttpWebRequest]::Create($url)
            $req.Method = "GET"
            $req.Timeout = 6000
            $req.ReadWriteTimeout = 6000
            $req.UserAgent = "PMZ-Craft-Wiki-Sync/1.0"
            $resp = $req.GetResponse()
            try {
                $stream = $resp.GetResponseStream()
                $ms = New-Object System.IO.MemoryStream
                $stream.CopyTo($ms)
                $bytes = $ms.ToArray()
                $ms.Dispose()
                $stream.Dispose()
                if (Test-IsValidPng $bytes) {
                    [System.IO.File]::WriteAllBytes($TargetPath, $bytes)
                    return $true
                }
            } finally {
                $resp.Close()
            }
        } catch {
            # Try next mirror silently
        }
    }
    return $false
}

$articles = @{}
$articleFilePaths = @{}
$databases = @{}
$skins = @{}

if (Test-Path $pagesDir) {
    # Scan for .base files (Obsidian databases) in pages/ and subfolders
    Get-ChildItem -Path $pagesDir -Filter "*.base" -Recurse | ForEach-Object {
        $name = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
        $content = [System.IO.File]::ReadAllText($_.FullName, [System.Text.Encoding]::UTF8)
        
        $filterTag = "Player"
        if ($content -match 'file\.tags\.contains\("([^"]+)"\)') {
            $filterTag = $matches[1]
        }

        $excludeNames = @()
        foreach ($exMatch in [regex]::Matches($content, 'file\.name\s*!=\s*"([^"]+)"')) {
            $excludeNames += [string]$exMatch.Groups[1].Value
        }
        
        $relPath = $_.FullName.Substring($pagesDir.Length).TrimStart('\/')
        $category = [System.IO.Path]::GetDirectoryName($relPath)

        $databases[$name] = @{
            name = [string]$name
            filterTag = [string]$filterTag
            excludeNames = $excludeNames
            category = [string]$category
            relPath = [string]$relPath
        }
    }

    # Scan for .md files (Obsidian articles) in pages/ and subfolders (skipping templates/ and backup copies)
    Get-ChildItem -Path $pagesDir -Filter "*.md" -Recurse | Where-Object {
        $_.BaseName -notmatch '(?i)(– копія|- copy|\.bak$)' -and
        $_.FullName -notmatch '(?i)[\\/]templates[\\/]'
    } | ForEach-Object {
        $title = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
        $raw = [System.IO.File]::ReadAllText($_.FullName, [System.Text.Encoding]::UTF8)
        
        $tags = @()
        $body = $raw
        $metadata = @{}

        # Check for frontmatter
        if ($raw -match '(?s)^---\r?\n(.*?)\r?\n---\r?\n?(.*)$') {
            $frontmatter = $matches[1]
            $body = $matches[2]

            # Parse tags
            if ($frontmatter -match '(?ms)tags:\s*\r?\n((?:\s*-\s*[^\r\n]+\r?\n?)+)') {
                $tagLines = $matches[1] -split "\r?\n"
                foreach ($tl in $tagLines) {
                    if ($tl -match '-\s*([^\r\n]+)') {
                        $tags += [string]$matches[1].Trim()
                    }
                }
            } elseif ($frontmatter -match 'tags:\s*\[([^\]]+)\]') {
                $tagList = $matches[1] -split ","
                foreach ($t in $tagList) {
                    $tags += [string]$t.Trim()
                }
            } elseif ($frontmatter -match 'tags:\s*([^\r\n]+)') {
                $tags += [string]$matches[1].Trim()
            }

            # Parse other key: value pairs (including multi-line & inline YAML lists)
            $fmLines = $frontmatter -split "\r?\n"
            $currentKey = $null
            $mediaKeys = @('skin', 'head', 'image', 'avatar', 'logo', 'banner', 'map', 'icon', 'flag', 'emblem', 'coat_of_arms', 'герб', 'прапор', 'банер', 'логотип')
            foreach ($line in $fmLines) {
                if ($currentKey -and $currentKey -ne "tags" -and $line -match '^\s+-\s*(.+)$') {
                    $itemVal = Unquote-YamlValue $matches[1]
                    if ($itemVal) {
                        if ($metadata.ContainsKey($currentKey) -and -not [string]::IsNullOrWhiteSpace($metadata[$currentKey])) {
                            $metadata[$currentKey] = $metadata[$currentKey] + ", " + $itemVal
                        } else {
                            $metadata[$currentKey] = [string]$itemVal
                        }
                    }
                } elseif ($line -match '^([A-Za-zА-Яа-яІіЇїЄєҐґ0-9_][A-Za-zА-Яа-яІіЇїЄєҐґ0-9_\- ]*?)\s*:\s*(.*)$') {
                    $k = $matches[1].Trim()
                    $rawVal = $matches[2].Trim()
                    $currentKey = $k
                    if ($k -ne "tags") {
                        # Handle inline YAML list: [item1, item2]
                        if ($rawVal -match '^\[(.*)\]$') {
                            $parts = ($matches[1] -split ",") | ForEach-Object { Unquote-YamlValue $_ } | Where-Object { $_ -ne "" }
                            $v = $parts -join ", "
                        } else {
                            $v = Unquote-YamlValue $rawVal
                        }
                        if ($v -match '(?i)PMZ_Wiki[\\/](.*)$') {
                            $v = $matches[1]
                        }
                        if ($k.ToLower() -in $mediaKeys) {
                            $v = $v -replace '\\', '/'
                        }
                        $metadata[$k] = [string]$v
                    }
                }
            }
        }

        $relPath = $_.FullName.Substring($pagesDir.Length).TrimStart('\/')
        $category = [System.IO.Path]::GetDirectoryName($relPath)

        # Auto-download Minecraft skin PNG by nick for players if no local skin file exists yet
        $isPlayer = ($category -ieq 'Players') -or (($tags | Where-Object { $_ -imatch '^(player|гравець|гравці)$' }).Count -gt 0)
        if ($isPlayer) {
            $nick = ""
            foreach ($nk in @('nick', 'nickname', 'username')) {
                if ($metadata.ContainsKey($nk) -and -not [string]::IsNullOrWhiteSpace($metadata[$nk])) {
                    $nick = $metadata[$nk].Trim()
                    break
                }
            }

            $explicitSkin = ""
            if ($metadata.ContainsKey('skin') -and -not [string]::IsNullOrWhiteSpace($metadata['skin'])) {
                $explicitSkin = $metadata['skin'].Trim()
            }

            $titleSkinPath = Join-Path $skinsDir ($title + ".png")
            $nickSkinPath = if ($nick) { Join-Path $skinsDir ($nick + ".png") } else { "" }

            $hasLocalSkin = $false
            if ($explicitSkin -and -not ($explicitSkin -match '^https?://')) {
                $cleanExplicit = ($explicitSkin -replace '^!*\[\[(.*?)\]\]$', '$1').Trim()
                $candidatePaths = @(
                    (Join-Path $PSScriptRoot $cleanExplicit),
                    (Join-Path $skinsDir $cleanExplicit)
                )
                foreach ($cp in $candidatePaths) {
                    if (Test-Path $cp) { $hasLocalSkin = $true; break }
                }
            }
            if (-not $hasLocalSkin -and (Test-Path $titleSkinPath)) { $hasLocalSkin = $true }
            if (-not $hasLocalSkin -and $nickSkinPath -and (Test-Path $nickSkinPath)) { $hasLocalSkin = $true }

            if (-not $hasLocalSkin -and $nick) {
                Write-Host "Downloading skin for $title ($nick)..."
                if (Download-MinecraftSkin -Nick $nick -TargetPath $nickSkinPath) {
                    Write-Host "  Saved: images/skins/$nick.png"
                } else {
                    Write-Host "  Could not download skin for $nick (will use fallback)"
                }
            }
        }

        $articles[$title] = @{
            title = [string]$title
            tags = $tags
            metadata = $metadata
            content = [string]$body
            fileName = [string]$_.Name
            category = [string]$category
            relPath = [string]$relPath
        }
        $articleFilePaths[$title] = $_.FullName
    }

    # =========================================================================
    # Bi-directional Map <-> Obsidian Location Hierarchy Sync
    # Priority: fill empty fields from either side; on conflict, Obsidian wins.
    # =========================================================================
    $mapDataPath = Join-Path $PSScriptRoot "map\base_map_data.js"
    if (Test-Path $mapDataPath) {
        try {
            $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
            $mapRaw = [System.IO.File]::ReadAllText($mapDataPath, [System.Text.Encoding]::UTF8)
            if ($mapRaw -match '(?s)^(.*?window\.PMZ_BASE_MAP_DATA\s*=\s*)(\{.*\})\s*;?\s*$') {
                $mapPrefix = $matches[1]
                $mapJsonStr = $matches[2]
                $mapObj = $mapJsonStr | ConvertFrom-Json

                if ($mapObj -and $mapObj.zones) {
                    $normFn = { param([string]$s) if (-not $s) { return "" }; return (($s -replace '\s+', ' ').Trim().ToLower()) }
                    $cleanFn = { param([string]$s) if (-not $s) { return "" }; return (($s -replace '\s+', ' ').Trim()) }
                    $stripLinkFn = {
                        param([string]$s)
                        if (-not $s) { return "" }
                        $t = $s.Trim()
                        if ($t -match '^\[\[([^\]|]+)(?:\|[^\]]+)?\]\]$') { return $matches[1].Trim() }
                        return ($t -replace '^!*\[\[', '' -replace '\]\]$', '').Trim()
                    }

                    # Collect Location articles
                    $locArtByNorm = @{}
                    $locArticles = @()
                    foreach ($ak in $articles.Keys) {
                        $a = $articles[$ak]
                        $aCat = ($a.category + "").ToLower()
                        $aTags = @($a.tags | ForEach-Object { ($_ + "").ToLower() })
                        $isLoc = ($aCat -eq 'location' -or $aCat -eq 'locations' -or ($aTags -contains 'location') -or ($aTags -contains 'локація') -or ($aTags -contains 'локації'))
                        if ($isLoc) {
                            $locArticles += $a
                            $nk = & $normFn $a.title
                            if ($nk) { $locArtByNorm[$nk] = $a }
                        }
                    }

                    # Index map zones
                    $zonesById = @{}
                    $zonesByLink = @{}
                    $zonesByName = @{}
                    foreach ($z in $mapObj.zones) {
                        if ($z.id) { $zonesById[[string]$z.id] = $z }
                        if ($z.link) {
                            $lk = & $normFn ([string]$z.link)
                            if ($lk -and -not $zonesByLink.ContainsKey($lk)) { $zonesByLink[$lk] = $z }
                        }
                        if ($z.name) {
                            $zn = & $normFn ([string]$z.name)
                            if ($zn -and -not $zonesByName.ContainsKey($zn)) { $zonesByName[$zn] = $z }
                        }
                    }

                    $mapDirty = $false
                    $mdUpdatedCount = 0
                    $mapUpdatedCount = 0

                    function Find-ZoneForTitle {
                        param([string]$TargetTitle)
                        $tk = & $normFn $TargetTitle
                        if (-not $tk) { return $null }
                        if ($zonesByLink.ContainsKey($tk)) { return $zonesByLink[$tk] }
                        if ($zonesByName.ContainsKey($tk)) { return $zonesByName[$tk] }
                        return $null
                    }

                    function Test-MapCycle {
                        param([string]$ZoneId, [string]$CandidateParentId)
                        if (-not $ZoneId -or -not $CandidateParentId) { return $false }
                        if ($ZoneId -eq $CandidateParentId) { return $true }
                        $curr = $CandidateParentId
                        $guard = 0
                        while ($curr -and $guard -lt 25) {
                            if ($curr -eq $ZoneId) { return $true }
                            if (-not $zonesById.ContainsKey($curr)) { break }
                            $curr = [string]$zonesById[$curr].parentId
                            $guard++
                        }
                        return $false
                    }

                    # Step A: Auto-link empty zone.link where name matches a Location article
                    foreach ($a in $locArticles) {
                        $z = Find-ZoneForTitle -TargetTitle $a.title
                        if ($z) {
                            $curLink = if ($z.PSObject.Properties['link']) { ([string]$z.link).Trim() } else { "" }
                            if (-not $curLink) {
                                $z | Add-Member -NotePropertyName 'link' -NotePropertyValue ([string]$a.title) -Force
                                $zonesByLink[(& $normFn $a.title)] = $z
                                $mapDirty = $true
                                $mapUpdatedCount++
                            }
                        }
                    }

                    # Step B: Sync parent <-> parentId (Obsidian wins if both set; fill empty side otherwise)
                    foreach ($a in $locArticles) {
                        $z = Find-ZoneForTitle -TargetTitle $a.title
                        if (-not $z) { continue }

                        $meta = $a.metadata
                        $mdParentRaw = ""
                        foreach ($pk in @('parent', 'належить до', 'держава', 'state')) {
                            if ($meta.ContainsKey($pk) -and -not [string]::IsNullOrWhiteSpace($meta[$pk])) {
                                $mdParentRaw = [string]$meta[$pk]
                                break
                            }
                        }
                        $mdParentTarget = & $stripLinkFn $mdParentRaw

                        $curMapParentId = if ($z.PSObject.Properties['parentId'] -and $z.parentId) { [string]$z.parentId } else { "" }
                        $mapParentZone = if ($curMapParentId -and $zonesById.ContainsKey($curMapParentId)) { $zonesById[$curMapParentId] } else { $null }

                        if ($mdParentTarget) {
                            # Obsidian has explicit parent -> Obsidian wins -> update Map parentId
                            $targetParentZone = Find-ZoneForTitle -TargetTitle $mdParentTarget
                            if ($targetParentZone -and $targetParentZone.id -and ($curMapParentId -ne [string]$targetParentZone.id)) {
                                if (-not (Test-MapCycle -ZoneId ([string]$z.id) -CandidateParentId ([string]$targetParentZone.id))) {
                                    $z | Add-Member -NotePropertyName 'parentId' -NotePropertyValue ([string]$targetParentZone.id) -Force
                                    $mapDirty = $true
                                    $mapUpdatedCount++
                                }
                            }
                        } elseif ($mapParentZone) {
                            # Obsidian parent is empty, Map has valid parentId -> write parent into .md frontmatter
                            $pLink = if ($mapParentZone.PSObject.Properties['link'] -and $mapParentZone.link) { [string]$mapParentZone.link } else { "" }
                            $pCleanName = & $cleanFn ([string]$mapParentZone.name)
                            $pDisplayTitle = if ($pLink -and $locArtByNorm.ContainsKey((& $normFn $pLink))) {
                                $locArtByNorm[(& $normFn $pLink)].title
                            } elseif ($pCleanName -and $locArtByNorm.ContainsKey((& $normFn $pCleanName))) {
                                $locArtByNorm[(& $normFn $pCleanName)].title
                            } else {
                                $pCleanName
                            }

                            if ($pDisplayTitle) {
                                $wikiVal = "[[$pDisplayTitle]]"
                                $meta['parent'] = $wikiVal

                                $mdPath = $articleFilePaths[$a.title]
                                if ($mdPath -and (Test-Path $mdPath)) {
                                    $mdText = [System.IO.File]::ReadAllText($mdPath, [System.Text.Encoding]::UTF8)
                                    $nl = if ($mdText.Contains("`r`n")) { "`r`n" } else { "`n" }
                                    if ($mdText -match '(?s)^---\r?\n(.*?)\r?\n---(.*)$') {
                                        $fmBlock = $matches[1]
                                        $restBlock = $matches[2]
                                        $newLine = "parent: `"$wikiVal`""
                                        if ($fmBlock -match '(?m)^parent\s*:\s*$') {
                                            $fmUpdated = [regex]::Replace($fmBlock, '(?m)^parent\s*:\s*$', $newLine, 1)
                                        } elseif ($fmBlock -notmatch '(?m)^parent\s*:') {
                                            $fmUpdated = $fmBlock.TrimEnd("`r", "`n") + $nl + $newLine
                                        } else {
                                            $fmUpdated = $fmBlock
                                        }
                                        if ($fmUpdated -ne $fmBlock) {
                                            $newMdText = "---" + $nl + $fmUpdated + $nl + "---" + $restBlock
                                            [System.IO.File]::WriteAllText($mdPath, $newMdText, $utf8NoBom)
                                            $mdUpdatedCount++
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if ($mapDirty) {
                        $newMapJson = $mapObj | ConvertTo-Json -Depth 10 -Compress
                        $newMapContent = $mapPrefix + $newMapJson + ";" + "`n"
                        [System.IO.File]::WriteAllText($mapDataPath, $newMapContent, $utf8NoBom)
                    }
                    if ($mdUpdatedCount -gt 0 -or $mapUpdatedCount -gt 0) {
                        Write-Host "Map <-> Obsidian sync: updated $mdUpdatedCount .md file(s) and $mapUpdatedCount map field(s)"
                    }
                }
            }
        } catch {
            Write-Host "Warning: Map <-> Obsidian sync skipped due to error: $_"
        }
    }

    # Also embed any local PNG referenced explicitly in article metadata (skin / head)
    foreach ($artKey in $articles.Keys) {
        $artMeta = $articles[$artKey].metadata
        foreach ($mk in @('skin', 'head')) {
            if ($artMeta.ContainsKey($mk) -and -not [string]::IsNullOrWhiteSpace($artMeta[$mk])) {
                $rawRef = ($artMeta[$mk] -replace '^!*\[\[(.*?)\]\]$', '$1').Trim()
                if ($rawRef -and -not ($rawRef -match '^https?://') -and -not $skins.ContainsKey($rawRef)) {
                    $refPath = Join-Path $PSScriptRoot ($rawRef -replace '/', '\')
                    if ((Test-Path $refPath) -and -not (Get-Item $refPath).PSIsContainer) {
                        try {
                            $bytes = [System.IO.File]::ReadAllBytes($refPath)
                            if (Test-IsValidPng $bytes) {
                                $dataUri = "data:image/png;base64," + [Convert]::ToBase64String($bytes)
                                $skins[$rawRef] = $dataUri
                            }
                        } catch {}
                    }
                }
            }
        }
    }

    # Embed all local PNG skins from images/skins/ as Base64 data URIs
    # (Prevents canvas/WebGL tainting when opening wiki locally via file://)
    if (Test-Path $skinsDir) {
        Get-ChildItem -Path $skinsDir -Filter "*.png" -File | ForEach-Object {
            try {
                $bytes = [System.IO.File]::ReadAllBytes($_.FullName)
                if (Test-IsValidPng $bytes) {
                    $b64 = [Convert]::ToBase64String($bytes)
                    $dataUri = "data:image/png;base64,$b64"
                    $relKey = ("images/skins/" + $_.Name)
                    $skins[$relKey] = $dataUri
                    $skins[$_.Name] = $dataUri
                    $skins[$_.BaseName] = $dataUri
                }
            } catch {
                Write-Host "Failed to embed skin $($_.Name): $_"
            }
        }
    }
}

# Build lightweight path index of all images (screenshots, banners, logos, attachments in images/ and pages/)
# so Obsidian embeds like ![[2026-01-11_15.56.21.png]] resolve automatically without Base64 bloat
$wikiImages = @{}
$imgExts = @('.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg')
$scanRoots = @(
    (Join-Path $PSScriptRoot "images\screenshots"),
    (Join-Path $PSScriptRoot "images"),
    $pagesDir
)
foreach ($root in $scanRoots) {
    if (Test-Path $root) {
        Get-ChildItem -Path $root -Recurse -File | ForEach-Object {
            $ext = $_.Extension.ToLower()
            if ($ext -in $imgExts) {
                $rel = $_.FullName.Substring($PSScriptRoot.Length).TrimStart('\/') -replace '\\', '/'
                $fileKey = $_.Name
                $fileKeyLow = $_.Name.ToLower()
                $relLow = $rel.ToLower()
                if (-not $wikiImages.ContainsKey($fileKey)) {
                    $wikiImages[$fileKey] = $rel
                }
                if (-not $wikiImages.ContainsKey($fileKeyLow)) {
                    $wikiImages[$fileKeyLow] = $rel
                }
                $wikiImages[$relLow] = $rel
            }
        }
    }
}

$jsonDatabases = $databases | ConvertTo-Json -Depth 5
$jsonArticles = $articles | ConvertTo-Json -Depth 5
$jsonSkins = if ($skins.Count -gt 0) { $skins | ConvertTo-Json -Depth 3 } else { "{}" }
$jsonWikiImages = if ($wikiImages.Count -gt 0) { $wikiImages | ConvertTo-Json -Depth 3 } else { "{}" }

$buildVersion = (Get-Date).ToString("yyyyMMddHHmmss")

$jsContent = @"
// Auto-generated from Obsidian files in pages/
window.WIKI_BUILD_VERSION = "$buildVersion";
window.WIKI_DATABASES = $jsonDatabases;
window.WIKI_ARTICLES = $jsonArticles;
window.WIKI_SKINS = $jsonSkins;
window.WIKI_IMAGES = $jsonWikiImages;
"@

[System.IO.File]::WriteAllText($outputJs, $jsContent, [System.Text.Encoding]::UTF8)

# Auto-bump cache-busting ?v=<timestamp> on local CSS/JS/frame assets in empty.html and index.html
# so iOS Safari and mobile browsers immediately fetch fresh scripts/styles after every GitHub Pages deploy
$versionedAssets = @(
    'style.css',
    'template_styles.css',
    'pmz_design.css',
    'wiki_common.css',
    'wiki_common.js',
    'minecraft_fonts.css',
    'marked.min.js',
    'pages_data.js',
    'skin_renderer.js',
    'evolution_graph.js',
    'map/base_map_data.js',
    'map/tiles_manifest.js',
    'location_map_widget.js',
    'location_tree.js',
    'iceberg.css',
    'base_iceberg_data.js',
    'iceberg.js',
    'enchantments.css',
    'enchantments_data.js',
    'base_trading_hall_data.js',
    'enchantments.js',
    'images/icons/map-frame.png'
)
foreach ($htmlName in @('empty.html', 'index.html')) {
    $htmlPath = Join-Path $PSScriptRoot $htmlName
    if (Test-Path $htmlPath) {
        $htmlText = [System.IO.File]::ReadAllText($htmlPath, [System.Text.Encoding]::UTF8)
        $updated = $htmlText
        foreach ($asset in $versionedAssets) {
            $escAsset = [regex]::Escape($asset)
            $pattern = "(?<=['""])($escAsset)(?:\?v=[0-9a-zA-Z_\-]+)?(?=['""])"
            $updated = [regex]::Replace($updated, $pattern, ('$1?v=' + $buildVersion))
        }
        if ($updated -ne $htmlText) {
            [System.IO.File]::WriteAllText($htmlPath, $updated, [System.Text.Encoding]::UTF8)
        }
    }
}

$mapVersionedAssets = @(
    '../pmz_design.css',
    'map.css',
    '../pages_data.js',
    'map_assets.js',
    'base_map_data.js',
    'tiles_manifest.js',
    'map.js'
)
$mapHtmlPath = Join-Path $PSScriptRoot 'map\index.html'
if (Test-Path $mapHtmlPath) {
    $mapHtmlText = [System.IO.File]::ReadAllText($mapHtmlPath, [System.Text.Encoding]::UTF8)
    $mapUpdated = $mapHtmlText
    foreach ($asset in $mapVersionedAssets) {
        $escAsset = [regex]::Escape($asset)
        $pattern = "(?<=['""])($escAsset)(?:\?v=[0-9a-zA-Z_\-]+)?(?=['""])"
        $mapUpdated = [regex]::Replace($mapUpdated, $pattern, ('$1?v=' + $buildVersion))
    }
    if ($mapUpdated -ne $mapHtmlText) {
        [System.IO.File]::WriteAllText($mapHtmlPath, $mapUpdated, [System.Text.Encoding]::UTF8)
    }
}

$skinFileCount = if (Test-Path $skinsDir) { (Get-ChildItem -Path $skinsDir -Filter "*.png" -File).Count } else { 0 }
Write-Host "Synced $($databases.Count) database(s), $($articles.Count) article(s), $skinFileCount skin(s), and $($wikiImages.Count) image ref(s) to pages_data.js (v=$buildVersion)"

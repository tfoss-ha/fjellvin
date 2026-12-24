# Lager App Store-screenshots i noyaktige mal fra iPhone-skjermbilder.
# Kilde:  appstore/screenshots/raw/*.png|jpg  (iPhone-skjermbilder)
# Output: appstore/screenshots/iphone-1206x2622-NN.jpg  (Dynamic Island, medium - required)
#         appstore/screenshots/ipad13-2064x2752-NN.jpg  (iPad 13tom - required)
# Both formats: JPEG (ingen alpha-channel), eksakte pikmal.

Add-Type -AssemblyName System.Drawing

$root = Split-Path $PSScriptRoot -Parent
$src  = Join-Path $root "appstore\screenshots\raw"
$out  = Join-Path $root "appstore\screenshots"

if (-not (Test-Path $src)) { Write-Error "Mangler $src - legg iPhone-skjermbildene der."; exit 1 }

$files = Get-ChildItem $src -File | Where-Object { $_.Extension -match '^\.(png|jpe?g)$' } | Sort-Object Name
if (-not $files) { Write-Error "Ingen bilder funnet i $src"; exit 1 }

# Mal
$iphW = 1206; $iphH = 2622          # iPhone Dynamic Island (medium), required
$ipadW = 2064; $ipadH = 2752        # iPad 13tom, required
$bg = [System.Drawing.Color]::FromArgb(28, 25, 23)   # stone-900, appens morke tema

$encoder = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]92)

function Save-Jpeg($bmp, $path) {
    $bmp.Save($path, $encoder, $encParams)
    $bmp.Dispose()
}

function New-Resized($bmp, [int]$tw, [int]$th) {
    # Scale-to-cover + sentrert crop -> eksakte mal uten vrangforming
    $scale = [Math]::Max($tw / $bmp.Width, $th / $bmp.Height)
    $nw = [int][Math]::Ceiling($bmp.Width * $scale)
    $nh = [int][Math]::Ceiling($bmp.Height * $scale)
    $big = New-Object System.Drawing.Bitmap($nw, $nh)
    $g = [System.Drawing.Graphics]::FromImage($big)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($bmp, 0, 0, $nw, $nh)
    $g.Dispose(); $bmp.Dispose()
    $x = [int](($nw - $tw) / 2); $y = [int](($nh - $th) / 2)
    $crop = New-Object System.Drawing.Rectangle($x, $y, $tw, $th)
    $res = $big.Clone($crop, $big.PixelFormat)
    $big.Dispose()
    return $res
}

$i = 0
foreach ($f in $files) {
    $i++
    $n = $i.ToString('00')

    # 1) iPhone-versjon (eksakt 1206x2622) - New-Resized disposerer $bmp internt
    $bmp = [System.Drawing.Bitmap]::FromFile($f.FullName)
    $iph = New-Resized $bmp $iphW $iphH
    $iphPath = Join-Path $out "iphone-1206x2622-$n.jpg"
    Save-Jpeg $iph $iphPath
    Write-Output "iPhone: $iphPath"

    # 2) iPad-versjon (2064x2752): phonescreenshot sentrert pa morke bakgrunn.
    # Last paa nytt - den forste bitmapen er dispositionert.
    $bmp2 = [System.Drawing.Bitmap]::FromFile($f.FullName)
    $ipad = New-Object System.Drawing.Bitmap($ipadW, $ipadH)
    $g = [System.Drawing.Graphics]::FromImage($ipad)
    $g.Clear($bg)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    # Skaler til full hoyde, sentrert vannrett
    $sw = [int][Math]::Round($bmp2.Width * ($ipadH / $bmp2.Height))
    $sh = $ipadH
    $sx = [int](($ipadW - $sw) / 2)
    $g.DrawImage($bmp2, $sx, 0, $sw, $sh)
    $g.Dispose(); $bmp2.Dispose()
    $ipadPath = Join-Path $out "ipad13-2064x2752-$n.jpg"
    Save-Jpeg $ipad $ipadPath
    Write-Output "iPad:   $ipadPath"
}

Write-Output ""
Write-Output "Ferdig! $i skjermbilder prosessert."
Write-Output "Last opp iphone-*-filene under 'iPhone with Dynamic Island (medium display)'"
Write-Output "og ipad13-* under 'iPad 13-inch' i App Store Connect."
param(
    [string]$InputPath = "C:\Users\rafa_\.gemini\antigravity\brain\1fbc85f4-dde2-4fae-ac8d-a78b6d96edb4\scratch\fotos\terraza-portada.jpg",
    [string]$OutputPath = "public\images\terraza-portada.jpg"
)

Add-Type -AssemblyName System.Drawing

$outDir = Split-Path -Parent $OutputPath
if ($outDir -and -not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$src = New-Object System.Drawing.Bitmap($InputPath)
$w = $src.Width
$h = $src.Height

# Regiones de rostros en terraza-portada.jpg (1600x900)
# Cada entrada: x, y, width, height
$regions = @(
    @{ x = 1030; y = 635; w = 85; h = 85 },  # Persona izquierda (perfil)
    @{ x = 1170; y = 638; w = 65; h = 70 },  # Persona centro-fondo (de frente)
    @{ x = 1325; y = 648; w = 55; h = 70 },  # Persona derecha-fondo (parcial)
    @{ x = 1455; y = 642; w = 72; h = 85 }   # Persona extremo derecha (gafas)
)

# Crear copia de trabajo
$dst = New-Object System.Drawing.Bitmap($src)

foreach ($r in $regions) {
    $rx = [Math]::Max(0, $r.x)
    $ry = [Math]::Max(0, $r.y)
    $rw = [Math]::Min($r.w, $w - $rx)
    $rh = [Math]::Min($r.h, $h - $ry)

    # Extraer subimagen y aplicar desenfoque fuerte mediante downscale + upscale + box blur
    $rect = New-Object System.Drawing.Rectangle($rx, $ry, $rw, $rh)
    $crop = $src.Clone($rect, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)

    # Downscale muy pequeño para destruir rasgos faciales y reescalar suave
    $smallW = [Math]::Max(6, [int]($rw / 10))
    $smallH = [Math]::Max(6, [int]($rh / 10))
    $small = New-Object System.Drawing.Bitmap($smallW, $smallH)
    $gSmall = [System.Drawing.Graphics]::FromImage($small)
    $gSmall.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
    $gSmall.DrawImage($crop, 0, 0, $smallW, $smallH)
    $gSmall.Dispose()

    $blurred = New-Object System.Drawing.Bitmap($rw, $rh)
    $gBlur = [System.Drawing.Graphics]::FromImage($blurred)
    $gBlur.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $gBlur.DrawImage($small, 0, 0, $rw, $rh)
    $gBlur.Dispose()

    # Mezcla elíptica suave con los bordes originales
    $cx = $rw / 2.0
    $cy = $rh / 2.0
    $radX = $rw / 2.0
    $radY = $rh / 2.0

    for ($py = 0; $py -lt $rh; $py++) {
        for ($px = 0; $px -lt $rw; $px++) {
            $dx = ($px - $cx) / $radX
            $dy = ($py - $cy) / $radY
            $dist = [Math]::Sqrt($dx * $dx + $dy * $dy)
            if ($dist -lt 1.0) {
                $alpha = if ($dist -lt 0.6) { 1.0 } else { (1.0 - $dist) / 0.4 }
                $origC = $src.GetPixel($rx + $px, $ry + $py)
                $blurC = $blurred.GetPixel($px, $py)
                $nr = [int]($origC.R * (1 - $alpha) + $blurC.R * $alpha)
                $ng = [int]($origC.G * (1 - $alpha) + $blurC.G * $alpha)
                $nb = [int]($origC.B * (1 - $alpha) + $blurC.B * $alpha)
                $dst.SetPixel($rx + $px, $ry + $py, [System.Drawing.Color]::FromArgb(255, $nr, $ng, $nb))
            }
        }
    }

    $small.Dispose()
    $blurred.Dispose()
    $crop.Dispose()
}

# Guardar con alta calidad JPEG
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 90L)
$dst.Save((Join-Path (Get-Location) $OutputPath), $jpegCodec, $encParams)

$dst.Dispose()
$src.Dispose()
Write-Host "Guardado $OutputPath con rostros anonimizados."

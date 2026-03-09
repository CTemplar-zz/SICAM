Add-Type -AssemblyName System.Drawing
$imageFolder = "C:\SICAM\AndroidApp\app\src\main\assets\www\FotosCatastro"
$maxSize = 800
$quality = 60

$files = Get-ChildItem -Path $imageFolder -Filter "*.jpg"
$count = 0

foreach ($file in $files) {
    try {
        $img = [System.Drawing.Image]::FromFile($file.FullName)
        
        if ($img.Width -gt $maxSize -or $img.Height -gt $maxSize) {
            $ratio = [Math]::Min($maxSize / $img.Width, $maxSize / $img.Height)
            $newW = [int]($img.Width * $ratio)
            $newH = [int]($img.Height * $ratio)
            
            $newImg = New-Object System.Drawing.Bitmap($newW, $newH)
            $g = [System.Drawing.Graphics]::FromImage($newImg)
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.DrawImage($img, 0, 0, $newW, $newH)
            
            $img.Dispose()
            
            # Encoder for JPEG quality
            $encoder = [System.Drawing.Imaging.Encoder]::Quality
            $encoderParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
            $encoderParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter($encoder, [long]$quality)
            $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
            
            # Overwrite original
            $newImg.Save($file.FullName, $codec, $encoderParams)
            
            $g.Dispose()
            $newImg.Dispose()
            $count++
            Write-Host "Resized: $($file.Name)"
        }
        else {
            $img.Dispose()
        }
    }
    catch {
        Write-Host "Error processing $($file.Name): $($_.Exception.Message)"
    }
}

Write-Host "Total images optimized: $count"

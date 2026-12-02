Add-Type -AssemblyName System.Drawing

# Raster counterparts of favicon.svg. Outputs stay in the repository root.
$iconRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))

function New-TrackingSaIcon {
    param(
        [Parameter(Mandatory = $true)][int]$Size,
        [Parameter(Mandatory = $true)][string]$OutputPath,
        [switch]$Maskable
    )

    $bitmap = New-Object System.Drawing.Bitmap($Size, $Size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $background = [System.Drawing.ColorTranslator]::FromHtml("#101a28")
    $brush = New-Object System.Drawing.SolidBrush($background)
    $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#49d2ed"), [single](3 * $Size / 32.0))
    $shape = New-Object System.Drawing.Drawing2D.GraphicsPath
    $transform = New-Object System.Drawing.Drawing2D.Matrix
    try {
        $graphics.Clear([System.Drawing.Color]::Transparent)
        $unit = $Size / 32.0
        $corner = [single](16 * $unit)
        $side = [single]$Size
        $shape.AddArc(0, 0, $corner, $corner, 180, 90)
        $shape.AddArc($side - $corner, 0, $corner, $corner, 270, 90)
        $shape.AddArc($side - $corner, $side - $corner, $corner, $corner, 0, 90)
        $shape.AddArc(0, $side - $corner, $corner, $corner, 90, 90)
        $shape.CloseFigure()
        if ($Maskable) {
            # Full-bleed background; keep the mark inside the maskable safe area.
            $graphics.Clear($background)
            $scale = 0.72
            $offset = [single]((1 - $scale) * $Size / 2)
            $transform.Translate($offset, $offset)
            $transform.Scale([single]$scale, [single]$scale)
            $graphics.Transform = $transform
        } else {
            $graphics.FillPath($brush, $shape)
        }
        $points = [System.Drawing.PointF[]]@(
            [System.Drawing.PointF]::new([single](6 * $unit), [single](21 * $unit)),
            [System.Drawing.PointF]::new([single](12 * $unit), [single](11 * $unit)),
            [System.Drawing.PointF]::new([single](17 * $unit), [single](19 * $unit)),
            [System.Drawing.PointF]::new([single](26 * $unit), [single](7 * $unit))
        )
        $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Miter
        $graphics.DrawLines($pen, $points)
        $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $transform.Dispose()
        $shape.Dispose()
        $pen.Dispose()
        $brush.Dispose()
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}

New-TrackingSaIcon -Size 192 -OutputPath (Join-Path $iconRoot "icon-192.png")
New-TrackingSaIcon -Size 512 -OutputPath (Join-Path $iconRoot "icon-512.png")
New-TrackingSaIcon -Size 180 -OutputPath (Join-Path $iconRoot "apple-touch-icon.png")
New-TrackingSaIcon -Size 512 -OutputPath (Join-Path $iconRoot "maskable-icon-512.png") -Maskable

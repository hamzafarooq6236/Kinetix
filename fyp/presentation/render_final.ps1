$ErrorActionPreference='Stop'
$root='C:\Users\hp\OneDrive\Desktop\srs\srs'
$out=Join-Path $root 'presentation\final-render-v2'
New-Item -ItemType Directory -Path $out -Force | Out-Null
$ppt=New-Object -ComObject PowerPoint.Application
$issues=@()
try {
 $deck=$ppt.Presentations.Open((Join-Path $root 'output\pptx\Kinetix_SRS_Presentation_v2.pptx'),-1,0,0)
 foreach($slide in $deck.Slides){
  $slide.Export((Join-Path $out ('slide-'+$slide.SlideIndex+'.png')),'PNG',1440,810)
  foreach($shape in $slide.Shapes){
   if($shape.HasTextFrame -eq -1 -and $shape.TextFrame2.HasText -eq -1){
    $t=$shape.TextFrame2.TextRange
    if($t.BoundHeight -gt $shape.Height+2 -or $t.BoundWidth -gt $shape.Width+2){
     $issues+=@{slide=$slide.SlideIndex;text=$t.Text;boxHeight=$shape.Height;textHeight=$t.BoundHeight;boxWidth=$shape.Width;textWidth=$t.BoundWidth}
    }
   }
  }
 }
 $deck.Close()
} finally {$ppt.Quit()}
$issues | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $out 'text-fit.json') -Encoding utf8
Write-Output ('Rendered 32 slides; text-bound warnings: '+$issues.Count)

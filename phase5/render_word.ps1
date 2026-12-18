param([string]$InputDocx, [string]$PdfPath)
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$document = $null
try {
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $word.AutomationSecurity = 3
    $document = $word.Documents.Open($InputDocx, $false, $false)
    $null = $document.Fields.Update()
    $document.Repaginate()
    foreach ($contents in $document.TablesOfContents) { $contents.Update() }
    $null = $document.Fields.Update()
    $document.Repaginate()
    foreach ($contents in $document.TablesOfContents) { $contents.UpdatePageNumbers() }
    $document.Save()
    $document.ExportAsFixedFormat($PdfPath, 17)
    Write-Output ('Word ' + $word.Version + ' rendered ' + $document.ComputeStatistics(2) + ' pages')
} finally {
    if ($null -ne $document) { $document.Close(0); [System.Runtime.InteropServices.Marshal]::ReleaseComObject($document) | Out-Null }
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}

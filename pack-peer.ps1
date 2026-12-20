$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $files=@('peer-start.cmd','peer-setup.cmd','PEER.md','package.json','desktop','integrations','simulator')
  Compress-Archive -LiteralPath $files -DestinationPath 'iBuddy-Peer.zip' -Force
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip=[System.IO.Compression.ZipFile]::OpenRead((Resolve-Path 'iBuddy-Peer.zip').Path)
  try { $zip.Entries | Select-Object -ExpandProperty FullName } finally { $zip.Dispose() }
} finally { Pop-Location }

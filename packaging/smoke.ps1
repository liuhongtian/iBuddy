$ErrorActionPreference='Stop'
$version=(Get-Content ./package.json -Raw|ConvertFrom-Json).version
$env:IBUDDY_NO_TRAY='1'
$testRoot=Join-Path (Resolve-Path .build).Path ('check-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $testRoot | Out-Null
$env:USERPROFILE=$testRoot
$env:IBUDDY_HOME=$testRoot
$env:IBUDDY_CODEX_DESKTOP='0'
$env:IBUDDY_PORT='NO_DEVICE'
foreach($role in 'Hub','Peer'){
  $setup=(Resolve-Path "dist/Windows/iBuddy-$role-$version-win-x64.exe").Path
  $dest=Join-Path $testRoot "$role App"
  $proc=Start-Process -FilePath $setup -ArgumentList "/S /CHECK=1 /D=$dest" -WindowStyle Hidden -PassThru -Wait
  if($proc.ExitCode -ne 0 -or !(Test-Path "$dest/iBuddy.exe")){throw "install failed $role"}
  foreach($exe in @($setup,"$dest/iBuddy.exe","$dest/iBuddyTray.exe")){
    if((Get-Item $exe).VersionInfo.ProductVersion -ne $version){throw "Bad version: $exe"}
  }
  Push-Location $dest
  try{
    Get-Content "$PSScriptRoot/check.mjs" -Raw | & .\node.exe --input-type=module
    if($LASTEXITCODE){throw 'startup error'}
  }finally{Pop-Location}
  $un=Start-Process -FilePath "$dest\Uninstall.exe" -ArgumentList '/S /CHECK=1' -WindowStyle Hidden -PassThru -Wait
  for($i=0;$i -lt 30 -and (Test-Path $dest);$i++){Start-Sleep -Milliseconds 500}
  if(Test-Path $dest){Get-ChildItem $dest;throw "uninstall failed $role"}
  Write-Output "$role uninstall OK"
}

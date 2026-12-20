$ErrorActionPreference='Stop'
$ip='10.235.1.162'
$net='10.235.1.0/24'
$nic=(Get-NetIPAddress -AddressFamily IPv4 -IPAddress $ip -PrefixLength 24).InterfaceAlias
if (!$nic -or !(Get-NetAdapter -Physical | Where-Object { $_.Name -eq $nic -and $_.Status -eq 'Up' })) { throw 'Expected Ethernet interface is unavailable.' }
$node=(Get-Command node.exe).Source
foreach ($rule in @(@('TCP',17323),@('UDP',17324))) {
  $name='iBuddy-'+$rule[0]+'-'+$rule[1]+'-10.235.1.162'
  if(!(Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue)){
    New-NetFirewallRule -Name $name -DisplayName $name -Direction Inbound -Action Allow -Program $node -Protocol $rule[0] -LocalPort $rule[1] -LocalAddress $ip -RemoteAddress $net -InterfaceAlias $nic -Profile Public,Private -EdgeTraversalPolicy Block | Out-Null
  }
}

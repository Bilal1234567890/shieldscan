# Run AFTER: gh auth login (complete browser device flow)
Set-Location $PSScriptRoot\..

$gh = "C:\Program Files\GitHub CLI\gh.exe"
& $gh auth status
if ($LASTEXITCODE -ne 0) { exit 1 }

$repoName = "bms-alpha-shield-scan"
git remote remove origin 2>$null
& $gh repo create $repoName --private --source=. --remote=origin --push --description "BMS Alpha Tech Hub Shield Scan"

Write-Host "Repo created and pushed. Next: link in Vercel -> Project shieldscan -> Git -> Connect GitHub."
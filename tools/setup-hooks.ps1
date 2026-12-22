# Activates repo git hooks (core.hooksPath) in root and every submodule that ships tools/git-hooks/, and makes
# runit-esp/.venv: the Python of its hooks and descriptor tools (runit-esp/tools/find-python.sh). Safe to run again.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

foreach ($repo in @($root, (Join-Path $root 'runit-esp'), (Join-Path $root 'runit-app'))) {
    $hooks = Join-Path $repo 'tools\git-hooks'
    if (Test-Path $hooks) {
        git -C $repo config core.hooksPath tools/git-hooks
        $label = if ($repo -eq $root) { 'runit-project (root)' } else { Split-Path $repo -Leaf }
        Write-Host "Enabled hooks in $label -> tools/git-hooks"
    }
}

$esp = Join-Path $root 'runit-esp'
$requirements = Join-Path $esp 'tools\descriptors\requirements.txt'
if (Test-Path $requirements) {
    $ErrorActionPreference = 'Continue'  # Windows PowerShell 5.1 takes a native command's stderr for an error: exit codes decide
    $python = Join-Path $esp '.venv\Scripts\python.exe'
    if (-not (Test-Path $python)) {
        foreach ($candidate in @(@('py', '-3'), @('python3'), @('python'))) {
            $exe = Get-Command $candidate[0] -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
            if (-not $exe) { continue }
            $pre = @($candidate | Select-Object -Skip 1)
            # 3.9: the host tests need it (runit-esp/tests/host/README.md)
            & $exe.Source @pre -c 'import sys; sys.exit(sys.version_info < (3, 9))' 2>$null | Out-Null
            if ($LASTEXITCODE -ne 0) { continue }
            & $exe.Source @pre -m venv (Join-Path $esp '.venv')
            break
        }
    }
    if (-not (Test-Path $python)) {
        [Console]::Error.WriteLine('runit-esp\.venv was not made: Python 3.9+ is needed (py, python3 or python)')
        exit 1
    }
    & $python -m pip install --quiet --disable-pip-version-check -r $requirements
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'Python of runit-esp -> runit-esp\.venv'
}

# Shortcuts for install.ps1 and each extension's npm scripts.
# install.ps1 and the package.json files remain the source of truth; each recipe only calls them.
# Run `just` to list the recipes.

set windows-shell := ["powershell.exe", "-NoLogo", "-NoProfile", "-Command"]

# install.ps1 needs PowerShell 7; Windows PowerShell 5 cannot parse it.
powershell := "pwsh"

[private]
default:
    @just --list --unsorted

# Build every extension and link it into VS Code; then run Developer: Reload Window
[group('install')]
install:
    {{ powershell }} -NoProfile -ExecutionPolicy Bypass -File install.ps1

# Rebuild every extension even when it looks up to date, then link it
[group('install')]
reinstall:
    {{ powershell }} -NoProfile -ExecutionPolicy Bypass -File install.ps1 -Force

# Link the extensions as they are, without building
[group('install')]
link:
    {{ powershell }} -NoProfile -ExecutionPolicy Bypass -File install.ps1 -SkipBuild

# List the extensions
[group('develop')]
list:
    @{{ if os() == "windows" { "Get-ChildItem extensions -Directory -Name" } else { "ls extensions" } }}

# Compile one extension, such as `just build an-dr-sync`
[group('develop')]
build ext:
    npm --prefix extensions/{{ ext }} run compile

# Run one extension's tests, such as `just test an-dr-sync`
[group('develop')]
test ext:
    npm --prefix extensions/{{ ext }} test


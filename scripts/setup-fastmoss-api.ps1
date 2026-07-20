$ErrorActionPreference = "Stop"

$secureKey = Read-Host "FastMoss API key (input is hidden)" -AsSecureString
$keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)

try {
  $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)
  if ([string]::IsNullOrWhiteSpace($plainKey)) { throw "FastMoss API key cannot be empty" }
  [Environment]::SetEnvironmentVariable("FASTMOSS_API_KEY", $plainKey, "User")
} finally {
  if ($keyPointer -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer)
  }
  $plainKey = $null
  $secureKey.Dispose()
}

Write-Host "FastMoss API key was saved to the current Windows user environment."
Write-Host "Restart the terminal before running FastMoss validation."

$ErrorActionPreference = "Stop"

$browser = (Get-Command agent-browser.cmd -ErrorAction Stop).Source
$username = Read-Host "FastMoss username (stored only in the local secure credential vault)"
$securePassword = Read-Host "FastMoss password (input is hidden)" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)

try {
  $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
  $plainPassword | & $browser auth save fastmoss `
    --url "https://www.fastmoss.com/zh/e-commerce/search" `
    --username $username `
    --username-selector "#phone" `
    --password-selector "#password" `
    --submit-selector ".ant-modal button.ant-btn-primary" `
    --password-stdin
  if ($LASTEXITCODE -ne 0) { throw "Failed to save FastMoss credentials securely" }
} finally {
  if ($passwordPointer -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
  }
  $plainPassword = $null
  $securePassword.Dispose()
}

Write-Host "FastMoss credentials were saved securely. Daily runs will reuse the session and sign in when it expires."
Write-Host "CAPTCHA or two-factor verification must still be completed manually in the browser."

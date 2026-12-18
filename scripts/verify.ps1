param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern("^https?://")]
    [string]$BaseUrl
)

$ErrorActionPreference = "Stop"
$base = $BaseUrl.TrimEnd("/")
$origin = ([System.Uri]$base).GetLeftPart([System.UriPartial]::Authority)

function New-Client {
    $handler = [System.Net.Http.HttpClientHandler]::new()
    $handler.AllowAutoRedirect = $false
    $client = [System.Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromSeconds(60)
    return $client
}

function Assert-Response {
    param(
        [string]$Path,
        [int]$ExpectedStatus,
        [string]$ExpectedContent,
        [hashtable]$ExpectedHeaders = @{}
    )

    try {
        $response = Invoke-WebRequest -Uri "$base$Path" -SkipHttpErrorCheck -MaximumRedirection 0
    }
    catch {
        throw "Request to $Path failed: $($_.Exception.Message)"
    }

    if ($response.StatusCode -ne $ExpectedStatus) {
        throw "$Path returned $($response.StatusCode); expected $ExpectedStatus."
    }

    if ($ExpectedContent -and $response.Content -notmatch [regex]::Escape($ExpectedContent)) {
        throw "$Path did not contain expected content: $ExpectedContent"
    }

    foreach ($header in $ExpectedHeaders.GetEnumerator()) {
        $actual = $response.Headers[$header.Key] -join ","
        if ($actual -ne $header.Value) {
            throw "$Path header $($header.Key) was '$actual'; expected '$($header.Value)'."
        }
    }

    Write-Host "PASS $Path ($ExpectedStatus)"
    return $response
}

function Assert-Redirect {
    param(
        [string]$Path,
        [int]$ExpectedStatus,
        [string]$ExpectedLocation
    )

    $client = New-Client
    try {
        $response = $client.GetAsync("$base$Path").GetAwaiter().GetResult()
        $statusCode = [int]$response.StatusCode
        $location = $response.Headers.Location.OriginalString

        if ($statusCode -ne $ExpectedStatus) {
            throw "$Path returned $statusCode; expected $ExpectedStatus."
        }

        if ($location -ne $ExpectedLocation) {
            throw "$Path redirected to '$location'; expected '$ExpectedLocation'."
        }

        Write-Host "PASS $Path ($ExpectedStatus -> $ExpectedLocation)"
    }
    finally {
        $client.Dispose()
    }
}

function Invoke-ServerFunctionPost {
    param(
        [string]$Action,
        [string]$Message,
        [string]$Origin,
        [hashtable]$Headers = @{}
    )

    $client = New-Client
    try {
        $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post, "$base$Action")
        $form = [System.Net.Http.MultipartFormDataContent]::new()
        $form.Add([System.Net.Http.StringContent]::new($Message), "message")
        $request.Content = $form
        if ($Origin) {
            $request.Headers.TryAddWithoutValidation("Origin", $Origin) | Out-Null
        }
        foreach ($header in $Headers.GetEnumerator()) {
            $request.Headers.TryAddWithoutValidation($header.Key, $header.Value) | Out-Null
        }

        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        return [pscustomobject]@{
            Status   = [int]$response.StatusCode
            Location = $response.Headers.Location.OriginalString
            Body     = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        }
    }
    finally {
        $client.Dispose()
    }
}

function Assert-Streaming {
    param(
        [string]$Path,
        [string]$FirstMarker,
        [string]$FinalMarker
    )

    $client = New-Client
    try {
        $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
        $response = $client.GetAsync("$base$Path", [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        if ([int]$response.StatusCode -ne 200) {
            throw "$Path returned $([int]$response.StatusCode); expected 200."
        }

        $stream = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
        $buffer = [byte[]]::new(8192)
        $text = [System.Text.StringBuilder]::new()
        $firstAt = $null
        while (($read = $stream.Read($buffer, 0, $buffer.Length)) -gt 0) {
            [void]$text.Append([System.Text.Encoding]::UTF8.GetString($buffer, 0, $read))
            if ($null -eq $firstAt -and $text.ToString().Contains($FirstMarker)) {
                $firstAt = $stopwatch.Elapsed.TotalMilliseconds
            }
        }
        $completedAt = $stopwatch.Elapsed.TotalMilliseconds
        $body = $text.ToString()

        if ($null -eq $firstAt) {
            throw "$Path never returned the first marker: $FirstMarker"
        }
        if (-not $body.Contains($FinalMarker)) {
            throw "$Path did not contain the final marker: $FinalMarker"
        }

        $gap = $completedAt - $firstAt
        if ($gap -lt 1000) {
            throw "$Path appears buffered: first bytes at $([int]$firstAt) ms, completed at $([int]$completedAt) ms."
        }

        Write-Host "PASS $Path streamed (first bytes $([int]$firstAt) ms, completed $([int]$completedAt) ms)"
    }
    finally {
        $client.Dispose()
    }
}

Assert-Response -Path "/" -ExpectedStatus 200 -ExpectedContent "TanStack Start is running" | Out-Null
Assert-Response -Path "/api/health" -ExpectedStatus 200 -ExpectedContent '"status":"ok"' | Out-Null
Assert-Response -Path "/api/version" -ExpectedStatus 200 -ExpectedContent '"app":"tanstack-start"' | Out-Null
Assert-Response -Path "/dynamic" -ExpectedStatus 200 -ExpectedContent "Dynamic server-rendered page" | Out-Null
Assert-Response -Path "/products/widget-1" -ExpectedStatus 200 -ExpectedContent "Widget 1" | Out-Null
Assert-Response -Path "/products/unknown" -ExpectedStatus 404 -ExpectedContent "TanStack Start product not found" | Out-Null
Assert-Response -Path "/missing-page" -ExpectedStatus 404 -ExpectedContent "TanStack Start page not found" | Out-Null
Assert-Response -Path "/boom" -ExpectedStatus 500 -ExpectedContent "TanStack Start error boundary" | Out-Null
Assert-Redirect -Path "/legacy" -ExpectedStatus 308 -ExpectedLocation "/"
Assert-Response -Path "/middleware-check" -ExpectedStatus 200 -ExpectedContent "Middleware check" -ExpectedHeaders @{
    "x-builder-apps-proxy" = "active"
} | Out-Null
Assert-Response -Path "/brand/builder.svg" -ExpectedStatus 200 -ExpectedContent "<svg" | Out-Null
Assert-Response -Path "/static-check.txt" -ExpectedStatus 200 -ExpectedContent "static" | Out-Null

$formPage = Assert-Response -Path "/form" -ExpectedStatus 200 -ExpectedContent "TanStack Start POST server function"
$action = [regex]::Match($formPage.Content, 'action="(/_serverFn/[^"]+)"').Groups[1].Value
if (-not $action) {
    throw "/form did not render a server function form action."
}

$message = "verify-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$sameOrigin = Invoke-ServerFunctionPost -Action $action -Message $message -Origin $origin
if ($sameOrigin.Status -ne 303 -or $sameOrigin.Location -notmatch '/form\?saved=') {
    throw "Same-origin server function POST returned $($sameOrigin.Status) (Location '$($sameOrigin.Location)'); expected 303 to /form?saved=. Body: $($sameOrigin.Body)"
}
Write-Host "PASS POST $action with Origin $origin (303 -> $($sameOrigin.Location))"
Assert-Response -Path "/form" -ExpectedStatus 200 -ExpectedContent $message | Out-Null

$rpc = Invoke-ServerFunctionPost -Action $action -Message "$message-rpc" -Origin $origin -Headers @{ "x-tsr-serverfn" = "true" }
if ($rpc.Status -ne 200 -or $rpc.Body -notmatch '"isSerializedRedirect":true') {
    throw "Client-style server function call returned $($rpc.Status); expected 200 serialized redirect. Body: $($rpc.Body)"
}
Write-Host "PASS POST $action as client RPC (200 serialized redirect)"

$crossOrigin = Invoke-ServerFunctionPost -Action $action -Message "evil" -Origin "https://evil.example"
if ($crossOrigin.Status -ne 403) {
    throw "Cross-origin server function POST returned $($crossOrigin.Status); expected 403."
}
Write-Host "PASS POST $action with Origin https://evil.example rejected (403)"

$crossSite = Invoke-ServerFunctionPost -Action $action -Message "evil" -Origin $origin -Headers @{ "Sec-Fetch-Site" = "cross-site" }
if ($crossSite.Status -ne 403) {
    throw "Server function POST with Sec-Fetch-Site: cross-site returned $($crossSite.Status); expected 403."
}
Write-Host "PASS POST $action with Sec-Fetch-Site cross-site rejected (403)"

Assert-Streaming -Path "/streaming" -FirstMarker 'data-testid="fallback"' -FinalMarker "Deferred data resolved on the server"
Assert-Streaming -Path "/api/stream" -FirstMarker "chunk 1 of 5" -FinalMarker "chunk 5 of 5"

Write-Host "All TanStack Start endpoint checks passed."

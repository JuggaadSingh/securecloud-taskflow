$api = "http://localhost:3000"
$run = Get-Random

function New-TestUser($name) {
    $body = @{ email = "$name$run@example.com"; password = "testpass123" } | ConvertTo-Json
    $r = Invoke-RestMethod "$api/auth/register" -Method POST -ContentType "application/json" -Body $body
    return @{ Authorization = "Bearer $($r.token)" }
}

function Test-Blocked($label, $method, $url, $body) {
    try {
        Invoke-RestMethod $url -Method $method -Headers $userB -ContentType "application/json" -Body $body | Out-Null
        Write-Host "FAIL: $label was allowed"
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if ($code -eq 404) { Write-Host "PASS: $label blocked (404)" }
        else { Write-Host "CHECK: $label returned $code" }
    }
}

$userA = New-TestUser "usera"
$userB = New-TestUser "userb"

$taskBody = @{ title = "Private task"; description = "Owned by A" } | ConvertTo-Json
$created = Invoke-RestMethod "$api/tasks" -Method POST -Headers $userA -ContentType "application/json" -Body $taskBody
$url = "$api/tasks/$($created.task.id)"

$list = Invoke-RestMethod "$api/tasks" -Headers $userB
if ($list.count -eq 0) { Write-Host "PASS: B cannot see A's task" }
else { Write-Host "FAIL: B can see $($list.count) task(s)" }

$edit = @{ title = "Changed by B"; description = ""; status = "completed" } | ConvertTo-Json
Test-Blocked "B editing A's task" "PUT" $url $edit
Test-Blocked "B deleting A's task" "DELETE" $url $null

$mine = Invoke-RestMethod "$api/tasks" -Headers $userA
if ($mine.tasks[0].title -eq "Private task") { Write-Host "PASS: A's task is unchanged" }
else { Write-Host "FAIL: A's task was changed or removed" }
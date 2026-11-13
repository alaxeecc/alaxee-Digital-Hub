Option Explicit
On Error Resume Next
Dim request
Set request = CreateObject("WinHttp.WinHttpRequest.5.1")
request.SetTimeouts 500, 500, 1000, 1000
request.Open "POST", "http://127.0.0.1:5173/shutdown", False
request.Send
If Err.Number <> 0 Then
  MsgBox "The dashboard service could not be reached. It may already be stopped.", vbInformation, "alaXee Monitor"
Else
  MsgBox "The local dashboard service has been asked to stop.", vbInformation, "alaXee Monitor"
End If

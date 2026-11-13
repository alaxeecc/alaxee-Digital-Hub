Option Explicit

Dim fso, shell, root, nodePath, edgePath, url, command, ready, attempt
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(WScript.ScriptFullName)
url = "http://127.0.0.1:5173"
shell.CurrentDirectory = root

If Not IsReady() Then
  nodePath = FindNode()
  If nodePath = "" Then
    MsgBox "Node.js 22.12 or newer was not found. Install Node.js and retry.", vbExclamation, "alaXee Monitor"
    WScript.Quit 1
  End If
  command = Chr(34) & nodePath & Chr(34) & " " & Chr(34) & fso.BuildPath(root, "server.mjs") & Chr(34)
  shell.Run command, 0, False
  ready = False
  For attempt = 1 To 60
    WScript.Sleep 250
    If IsReady() Then
      ready = True
      Exit For
    End If
  Next
  If Not ready Then
    MsgBox "The local dashboard service did not start. Check whether port 5173 is already in use.", vbCritical, "alaXee Monitor"
    WScript.Quit 2
  End If
End If

edgePath = FindEdge()
If edgePath <> "" Then
  shell.Run Chr(34) & edgePath & Chr(34) & " --app=" & url & " --window-size=720,1280", 1, False
Else
  shell.Run url, 1, False
End If

Function FindNode()
  Dim candidates, item, candidate
  candidates = Array( _
    shell.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe"), _
    shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\nodejs\node.exe"), _
    shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\nodejs\node.exe") _
  )
  FindNode = ""
  For Each item In candidates
    If fso.FileExists(item) Then
      FindNode = item
      Exit Function
    End If
  Next
End Function

Function FindEdge()
  Dim candidates, item
  candidates = Array( _
    shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"), _
    shell.ExpandEnvironmentStrings("%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"), _
    shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe") _
  )
  FindEdge = ""
  For Each item In candidates
    If fso.FileExists(item) Then
      FindEdge = item
      Exit Function
    End If
  Next
End Function

Function IsReady()
  On Error Resume Next
  Dim request, body
  IsReady = False
  Set request = CreateObject("WinHttp.WinHttpRequest.5.1")
  request.SetTimeouts 300, 300, 500, 500
  request.Open "GET", url & "/health", False
  request.Send
  If Err.Number = 0 Then
    If request.Status = 200 Then
      body = request.ResponseText
      If InStr(1, body, "alaxee-vertical-monitor", vbTextCompare) > 0 Then IsReady = True
    End If
  End If
  Err.Clear
  Set request = Nothing
End Function

# Server kecil khusus komputer ini (localhost). Hanya melayani file demo di folder ini.
$port = 8765
$url = "http://localhost:$port/"
$files = @{ '/' = 'index.html'; '/index.html' = 'index.html'; '/app.js' = 'app.js'; '/lirik.js' = 'lirik.js'; '/lirik-ai.js' = 'lirik-ai.js'; '/config.js' = 'config.js'; '/pasang.html' = 'pasang.html'; '/engine.js' = 'engine.js'; '/separate.js' = 'separate.js'; '/sw.js' = 'sw.js'; '/favicon.ico' = 'favicon.ico'; '/favicon.svg' = 'favicon.svg'; '/version.json' = 'version.json'; '/manifest.webmanifest' = 'manifest.webmanifest'; '/icon-192.png' = 'icon-192.png'; '/icon-512.png' = 'icon-512.png' }
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try { $listener.Start() } catch { Write-Host "Port $port sedang dipakai. Tutup jendela Lantunin yang lain, lalu coba lagi."; Read-Host 'Tekan Enter'; exit 1 }
Write-Host "Lantunin berjalan di $url"
Write-Host 'Biarkan jendela ini terbuka selama bernyanyi. Tutup jendela ini untuk keluar.'
if (-not $env:KARAOKE_NO_BROWSER) { try { Start-Process msedge "--app=$url" } catch { Start-Process $url } }
while ($listener.IsListening) {
  $c = $listener.GetContext()
  try {
    $name = $files[$c.Request.Url.AbsolutePath]
    $c.Response.Headers.Add('Referrer-Policy', 'strict-origin-when-cross-origin')
    $c.Response.Headers.Add('Cache-Control', 'no-cache')
    if ($name) {
      $b = [System.IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $name))
      if ($name.EndsWith('.js')) { $c.Response.ContentType = 'text/javascript; charset=utf-8' } elseif ($name.EndsWith('.svg')) { $c.Response.ContentType = 'image/svg+xml' } elseif ($name.EndsWith('.ico')) { $c.Response.ContentType = 'image/x-icon' } elseif ($name.EndsWith('.png')) { $c.Response.ContentType = 'image/png' } elseif ($name.EndsWith('.webmanifest') -or $name.EndsWith('.json')) { $c.Response.ContentType = 'application/manifest+json' } else { $c.Response.ContentType = 'text/html; charset=utf-8' }
      $c.Response.ContentLength64 = $b.Length
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    } else { $c.Response.StatusCode = 404 }
  } catch { } finally { try { $c.Response.Close() } catch { } }
}

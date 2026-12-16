/* Browser and SUHAS GROUP visitors are directed to the official native Android app download page.
   Only the matching standalone native app may continue into its own web-backed routes. */
(function(){
 var ua=navigator.userAgent||'';
 var path=location.pathname||'';
 var isNet=/social/i.test(path);
 var isMessenger=/suhasmess/i.test(path);
 var name=isNet?'Suhas Net':'Suhas Messenger';
 var isMatchingNative=isNet?/SuhasNetNative/i.test(ua):isMessenger?/SuhasMessengerNative/i.test(ua):false;
 if(isMatchingNative)return;
 var dl=isNet?'/suhasnet/download/':'/suhasmess/download/';
 var logo=isNet?'/assets/suhas-net-logo-96.png':'/assets/suhas-messenger-icon-96.png';
 var css='body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#f3f6fb;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}.c{width:min(100%,400px);padding:30px 24px;text-align:center;border-radius:24px;background:#fff;box-shadow:0 12px 40px #0a2a6026}img{width:96px;height:96px;border-radius:22px;object-fit:contain}h1{margin:16px 0 8px;font-size:24px;color:#0a2f7d}p{margin:0 0 18px;color:#4c5870;line-height:1.55;font-size:15px}a{display:block;margin:10px 0 0;padding:14px;border-radius:14px;font-weight:800;text-decoration:none;font-size:17px}.p{background:#0b63e5;color:#fff}.s{background:#fff;color:#0b63e5;border:2px solid #0b63e5}';
 var body='<main class="c"><img src="'+logo+'" alt="'+name+'"><h1>'+name+'</h1><p>'+name+' is available as the official native Android app. Download the latest version and confirm installation on your phone.</p><a class="p" href="'+dl+'">Download / Install '+name+'</a><a class="s" href="/">Back to SUHAS GROUP</a></main>';
 document.open();document.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+name+' – Android app</title><style>'+css+'</style></head><body>'+body+'</body></html>');document.close();
})();
/* Suhas Net and Suhas Messenger are published only as the updated native Android apps.
   Inside those apps (user agent contains SuhasGroupApp) nothing changes; in any browser this page offers the app instead. */
(function(){
 var ua=navigator.userAgent||'';
 if(/SuhasGroupApp|SuhasNetNative|SuhasMessengerNative/i.test(ua)||window.SuhasNative)return;
 var isNet=/social/i.test(location.pathname),name=isNet?'Suhas Net':'Suhas Messenger';
 var dl=isNet?'/suhasnet/download/':'/suhasmess/download/';
 var pkg=isNet?'com.suhasNet.app':'com.suhasMessenger.app';
 var android=/android/i.test(ua);
 var open='intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package='+pkg+';end';
 var logo=isNet?'/assets/suhas-net-logo-96.png':'/assets/suhas-messenger-icon-96.png';
 var css='body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#f3f6fb;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}.c{width:min(100%,400px);padding:30px 24px;text-align:center;border-radius:24px;background:#fff;box-shadow:0 12px 40px #0a2a6026}img{width:96px;height:96px;border-radius:22px;object-fit:contain}h1{margin:16px 0 8px;font-size:24px;color:#0a2f7d}p{margin:0 0 18px;color:#4c5870;line-height:1.55;font-size:15px}a{display:block;margin:10px 0 0;padding:14px;border-radius:14px;font-weight:800;text-decoration:none;font-size:17px}.p{background:#0b63e5;color:#fff}.s{background:#fff;color:#0b63e5;border:2px solid #0b63e5}';
 var body='<main class="c"><img src="'+logo+'" alt="'+name+'"><h1>'+name+'</h1>'
  +'<p>'+(android?name+' now works only in the official, updated Android app.':name+' is available as an Android app. Open this page on an Android phone to install it.')+'</p>'
  +(android?'<a class="p" href="'+dl+'">Download the app</a><a class="s" href="'+open+'">Open the app</a>':'<a class="p" href="'+dl+'">App download page</a>')
  +'<a class="s" href="/">Back to SUHAS GROUP</a></main>';
 document.open();document.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+name+' – Android app</title><style>'+css+'</style></head><body>'+body+'</body></html>');document.close();
})();

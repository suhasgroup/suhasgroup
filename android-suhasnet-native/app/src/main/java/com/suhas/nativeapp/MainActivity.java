package com.suhas.nativeapp;

import android.app.*;
import android.os.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import org.json.JSONObject;
import org.json.JSONArray;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

public class MainActivity extends Activity {
  private static final String BLUE="#0B2E68", YELLOW="#FFD629", BG="#F3F5F8";
  private static final ExecutorService IO=Executors.newSingleThreadExecutor();
  private android.content.SharedPreferences session;
  private LinearLayout root, body, nav;
  private String token="", refresh="", email="", page="Home";
  private boolean busy=false;
  private boolean isMessenger(){return "messenger".equals(BuildConfig.APP_KIND);}
  private String appName(){return BuildConfig.APP_NAME;}

  @Override public void onCreate(Bundle b){
    super.onCreate(b);
    getWindow().setStatusBarColor(Color.parseColor(BLUE));
    getWindow().setNavigationBarColor(Color.WHITE);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    UpdateNotifier.start(this,isMessenger()?"suhasmessenger-latest":"suhasnet-latest",appName());
    if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
      requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},9101);
    }
    try{
      MasterKey key=new MasterKey.Builder(this).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
      session=EncryptedSharedPreferences.create(this,"suhas_native_session",key,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
    }catch(Exception e){
      new AlertDialog.Builder(this).setTitle("Secure storage unavailable")
        .setMessage("SUHAS cannot safely open the saved account on this device. No unencrypted token storage was created.")
        .setPositiveButton("Close",(d,w)->finish()).show();
      return;
    }
    token=session.getString("access_token",""); refresh=session.getString("refresh_token",""); email=session.getString("email","");
    if(token.isEmpty()||refresh.isEmpty()) login(); else renewSession();
  }

  private GradientDrawable bg(String c,int r){GradientDrawable d=new GradientDrawable();d.setColor(Color.parseColor(c));d.setCornerRadius(r);return d;}
  private TextView label(String s,int size,String color,boolean bold){
    TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(Color.parseColor(color));
    if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;
  }
  private LinearLayout col(){LinearLayout l=new LinearLayout(this);l.setOrientation(1);return l;}
  private LinearLayout row(){LinearLayout l=new LinearLayout(this);l.setOrientation(0);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
  private LinearLayout.LayoutParams lp(int w,int h){return new LinearLayout.LayoutParams(w,h);}
  private void frame(String title,boolean withNav){
    root=col();root.setBackgroundColor(Color.parseColor(BG));
    LinearLayout bar=row();bar.setPadding(18,12,14,12);bar.setBackgroundColor(Color.parseColor(BLUE));
    TextView mark=label(isMessenger()?"S | M":"S | N",22,YELLOW,true);bar.addView(mark,lp(-2,-2));
    TextView name=label("  "+title,18,"#FFFFFF",true);bar.addView(name,new LinearLayout.LayoutParams(0,-2,1));
    TextView menu=label("⋮",28,"#FFFFFF",true);menu.setGravity(Gravity.CENTER);bar.addView(menu,lp(34,42));menu.setOnClickListener(v->menu());
    root.addView(bar);
    ScrollView scroll=new ScrollView(this);body=col();body.setPadding(14,14,14,18);scroll.addView(body);
    root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
    if(withNav&&!isMessenger()) bottomNav();
    setContentView(root);
  }
  private void bottomNav(){
    nav=row();nav.setBackgroundColor(Color.WHITE);nav.setPadding(3,5,3,5);
    String[] tabs={"Home","Friends","Video","Reels","Alerts","Profile"};
    for(String tab:tabs){
      TextView b=label(tab,10,page.equals(tab)?BLUE:"#667085",page.equals(tab));b.setGravity(Gravity.CENTER);
      nav.addView(b,new LinearLayout.LayoutParams(0,52,1));b.setOnClickListener(v->{page=tab;showPage();});
    }
    root.addView(nav);
  }
  private void card(String title,String detail,String action,Runnable click){
    LinearLayout c=col();c.setBackground(bg("#FFFFFF",16));c.setPadding(16,14,16,14);
    LinearLayout.LayoutParams p=lp(-1,-2);p.bottomMargin=10;body.addView(c,p);
    c.addView(label(title,17,"#172B4D",true));
    TextView d=label(detail,13,"#667085",false);LinearLayout.LayoutParams dp=lp(-1,-2);dp.topMargin=5;c.addView(d,dp);
    if(action!=null){TextView a=label(action+"   ›",14,BLUE,true);a.setPadding(0,12,0,0);c.addView(a);c.setOnClickListener(v->click.run());}
  }
  private void showPage(){
    frame(appName(),true);
    if(isMessenger()){showMessenger();return;}
    switch(page){
      case "Home":
        card("Welcome to Suhas Net","Your professional network by SUHAS GROUP.",null,null);
        card("Create a post","Share an update with your connections.","Create post",()->info("Post composer","The native post composer and existing feed API are in the next migration stage."));
        card("My network","Connect with colleagues and professionals.","Open friends",()->{page="Friends";showPage();});
        card("Jobs & Careers","Explore professional opportunities.","Explore",()->info("Careers","Native careers integration is planned next."));
        break;
      case "Friends":showPeopleSearch();break;
      case "Video":card("Video","Native video feed and upload experience.","Next stage",()->{});break;
      case "Reels":card("Reels","Native short-video experience.","Next stage",()->{});break;
      case "Alerts":card("Notifications","Native notification centre.","Refresh",()->info("Notifications","Notification data integration is in progress."));break;
      case "Profile":card("My Profile",email,"Sign out",()->signOut());break;
    }
  }
  private void showMessenger(){
    frame(appName(),false);
    card("Chats","Your existing conversations will be connected to the native chat list.","Open chats",()->info("Chats","Native conversation and Supabase Realtime adapter is in progress."));
    card("People","Find Suhas Net members and send or accept connection requests.","Find people",()->showPeopleSearch());
    card("Calls","Audio and video calling.","Calls",()->info("Calls","Native WebRTC calling is not connected yet."));
    card("Account",email,"Sign out",()->signOut());
  }

  private String rest(String method,String path,JSONObject data)throws Exception{
    HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+"/rest/v1/"+path).openConnection();
    c.setRequestMethod(method);c.setConnectTimeout(15000);c.setReadTimeout(20000);
    c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);
    c.setRequestProperty("Authorization","Bearer "+token);
    c.setRequestProperty("Accept","application/json");
    if(data!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
      try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}}
    int code=c.getResponseCode();InputStream in=code>=200&&code<300?c.getInputStream():c.getErrorStream();
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;
    if(in!=null)while((n=in.read(buf))!=-1)bytes.write(buf,0,n);
    String response=new String(bytes.toByteArray(),StandardCharsets.UTF_8);c.disconnect();
    if(code<200||code>=300)throw new IOException("Supabase request failed ("+code+")");
    return response;
  }
  private void showPeopleSearch(){
    frame(appName(),!isMessenger());
    body.addView(label("Find people",24,BLUE,true));
    body.addView(label("Search Suhas Net members by name, role, company or skills.",13,"#667085",false));
    EditText query=new EditText(this);query.setSingleLine(true);query.setHint("Search people");query.setPadding(14,4,14,4);query.setBackground(bg("#FFFFFF",12));
    LinearLayout.LayoutParams qp=lp(-1,52);qp.topMargin=14;body.addView(query,qp);
    TextView go=label("Search",15,"#FFFFFF",true);go.setGravity(Gravity.CENTER);go.setBackground(bg(BLUE,12));
    LinearLayout.LayoutParams gp=lp(-1,48);gp.topMargin=9;body.addView(go,gp);
    LinearLayout results=col();LinearLayout.LayoutParams rp=lp(-1,-2);rp.topMargin=14;body.addView(results,rp);
    go.setOnClickListener(v->{String q=query.getText().toString().trim();if(q.length()<2){info("Search","Enter at least 2 characters.");return;}runPeopleSearch(q,results,go);});
    query.setOnEditorActionListener((v,action,event)->{go.performClick();return true;});
  }
  private void runPeopleSearch(String term,LinearLayout results,TextView go){
    results.removeAllViews();results.addView(label("Searching…",14,"#667085",false));go.setText("Searching…");go.setEnabled(false);
    IO.execute(()->{try{
      String safe=term.replace("%"," ").replace("*"," ").replace(","," ").replace("("," ").replace(")"," ").trim();
      String filter="(full_name.ilike.*"+safe+"*,position.ilike.*"+safe+"*,headline.ilike.*"+safe+"*,company.ilike.*"+safe+"*,skills.ilike.*"+safe+"*)";
      String path="suhas_public_profiles?select=user_id,full_name,position,headline,company,location,skills,profile_photo_url&or="+URLEncoder.encode(filter,"UTF-8")+"&limit=25";
      JSONArray people=new JSONArray(rest("GET",path,null));
      JSONArray relations=new JSONArray(rest("GET","suhas_friend_requests?select=id,sender_id,recipient_id,status&or="+URLEncoder.encode("(sender_id.eq."+userId()+",recipient_id.eq."+userId()+")","UTF-8"),null));
      runOnUiThread(()->{go.setText("Search");go.setEnabled(true);results.removeAllViews();
        if(people.length()==0){results.addView(label("No matching members found.",14,"#667085",false));return;}
        for(int i=0;i<people.length();i++){JSONObject p=people.optJSONObject(i);if(p==null)continue;String id=p.optString("user_id");if(id.equals(userId()))continue;
          String relation="none",requestId="";
          for(int j=0;j<relations.length();j++){JSONObject r=relations.optJSONObject(j);if(r==null)continue;String from=r.optString("sender_id"),to=r.optString("recipient_id"),status=r.optString("status");
            if((from.equals(id)&&to.equals(userId()))||(from.equals(userId())&&to.equals(id))){
              if("accepted".equals(status))relation="connected";
              else if("pending".equals(status)){relation=from.equals(userId())?"sent":"incoming";requestId=r.optString("id");}
            }
          }
          addPersonResult(results,p,relation,requestId);
        }
      });
    }catch(Exception e){runOnUiThread(()->{go.setText("Search");go.setEnabled(true);results.removeAllViews();results.addView(label("People search is unavailable. Check your connection and try again.",14,"#B42318",false));});}});
  }
  private String userId(){return session.getString("user_id","");}
  private void addPersonResult(LinearLayout parent,JSONObject p,String relation,String requestId){
    LinearLayout item=row();item.setBackground(bg("#FFFFFF",14));item.setPadding(12,10,12,10);
    LinearLayout.LayoutParams ip=lp(-1,-2);ip.bottomMargin=8;parent.addView(item,ip);
    TextView avatar=label(initials(p.optString("full_name")),16,BLUE,true);avatar.setGravity(Gravity.CENTER);avatar.setBackground(bg("#E8EEF8",40));item.addView(avatar,lp(44,44));
    LinearLayout details=col();LinearLayout.LayoutParams dp=new LinearLayout.LayoutParams(0,-2,1);dp.leftMargin=10;item.addView(details,dp);
    details.addView(label(p.optString("full_name","Suhas Net Member"),15,"#172B4D",true));
    String headline=p.optString("headline");if(headline.isEmpty())headline=p.optString("position");
    if(!p.optString("company").isEmpty())headline+=(headline.isEmpty()?"":" · ")+p.optString("company");
    if(headline.isEmpty())headline=p.optString("location","Suhas Net member");
    details.addView(label(headline,12,"#667085",false));
    TextView action=label("",12,BLUE,true);action.setGravity(Gravity.CENTER);action.setPadding(8,9,8,9);action.setBackground(bg("#EEF3FA",10));item.addView(action,lp(-2,-2));
    if("connected".equals(relation)){action.setText("Connected");action.setEnabled(false);}
    else if("sent".equals(relation)){action.setText("Request sent");action.setEnabled(false);}
    else if("incoming".equals(relation)){action.setText("Accept");action.setOnClickListener(v->respondToRequest(requestId,true,action));}
    else{action.setText("Add");action.setOnClickListener(v->sendFriendRequest(p.optString("user_id"),action));}
  }
  private String initials(String name){if(name==null||name.trim().isEmpty())return "S";String[] parts=name.trim().split("\\s+");String s=parts[0].substring(0,1);if(parts.length>1)s+=parts[parts.length-1].substring(0,1);return s.toUpperCase();}
  private void sendFriendRequest(String recipient,TextView action){
    action.setEnabled(false);IO.execute(()->{try{JSONObject data=new JSONObject();data.put("sender_id",userId());data.put("recipient_id",recipient);data.put("status","pending");rest("POST","suhas_friend_requests",data);
      runOnUiThread(()->{action.setText("Request sent");action.setEnabled(false);});
    }catch(Exception e){runOnUiThread(()->{action.setText("Try again");action.setEnabled(true);});}});
  }
  private void respondToRequest(String requestId,boolean accept,TextView action){
    action.setEnabled(false);IO.execute(()->{try{String path="suhas_friend_requests?id=eq."+URLEncoder.encode(requestId,"UTF-8")+"&recipient_id=eq."+userId();
      if(accept){JSONObject data=new JSONObject();data.put("status","accepted");rest("PATCH",path,data);}
      else rest("DELETE",path,null);
      runOnUiThread(()->{action.setText(accept?"Connected":"Ignored");});
    }catch(Exception e){runOnUiThread(()->{action.setText("Try again");action.setEnabled(true);});}});
  }

  private void menu(){
    String[] items=isMessenger()?new String[]{"Chats","People","Calls","Profile","Sign out"}:new String[]{"Home","Friends","Video","Reels","Alerts","Profile","Sign out"};
    new AlertDialog.Builder(this).setTitle(appName()).setItems(items,(d,w)->{
      if(items[w].equals("Sign out"))signOut();
      else if(isMessenger()){if("People".equals(items[w]))showPeopleSearch();else info(items[w],"This native feature is being migrated.");}
      else{page=items[w];showPage();}
    }).show();
  }
  private void info(String title,String msg){new AlertDialog.Builder(this).setTitle(title).setMessage(msg).setPositiveButton("OK",null).show();}
  private void login(){
    frame(appName(),false);body.addView(label("Welcome back",26,BLUE,true));
    body.addView(label("Sign in to continue to "+appName()+".",14,"#667085",false));
    EditText em=new EditText(this);em.setHint("Email address");em.setSingleLine(true);em.setInputType(33);em.setPadding(14,4,14,4);em.setBackground(bg("#FFFFFF",12));
    LinearLayout.LayoutParams p=lp(-1,54);p.topMargin=22;body.addView(em,p);
    EditText pw=new EditText(this);pw.setHint("Password");pw.setSingleLine(true);pw.setInputType(129);pw.setPadding(14,4,14,4);pw.setBackground(bg("#FFFFFF",12));
    LinearLayout.LayoutParams q=lp(-1,54);q.topMargin=12;body.addView(pw,q);
    TextView go=label("Sign In",16,"#FFFFFF",true);go.setGravity(Gravity.CENTER);go.setBackground(bg(BLUE,12));
    LinearLayout.LayoutParams r=lp(-1,52);r.topMargin=18;body.addView(go,r);
    TextView msg=label("",13,"#B42318",false);msg.setPadding(2,12,2,2);body.addView(msg);
    go.setOnClickListener(v->{
      String e=em.getText().toString().trim(),pass=pw.getText().toString();
      if(e.isEmpty()||pass.isEmpty()){msg.setText("Enter your email and password.");return;}
      if(busy)return;busy=true;go.setText("Signing in…");msg.setText("");
      IO.execute(()->{try{
        JSONObject data=new JSONObject();data.put("email",e);data.put("password",pass);
        JSONObject result=post("/auth/v1/token?grant_type=password",data,null);
        String a=result.optString("access_token"),rr=result.optString("refresh_token");JSONObject authUser=result.optJSONObject("user");String uid=authUser==null?"":authUser.optString("id");
        if(a.isEmpty()||rr.isEmpty()||uid.isEmpty())throw new Exception("No complete session returned");
        runOnUiThread(()->{token=a;refresh=rr;email=e;session.edit().putString("access_token",a).putString("refresh_token",rr).putString("email",e).putString("user_id",uid).apply();busy=false;showPage();});
      }catch(Exception ex){
        String reason=ex.getMessage();
        if(reason==null||reason.trim().isEmpty())reason="Please check your internet connection and try again.";
        reason=reason.replaceAll("\\s+"," ").trim();
        if(reason.length()>170)reason=reason.substring(0,170);
        final String visibleReason=reason;
        runOnUiThread(()->{busy=false;go.setText("Sign In");msg.setText("Sign in failed: "+visibleReason);});
      }});
    });
  }
  private JSONObject post(String path,JSONObject data,String bearer)throws Exception{
    HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+path).openConnection();
    c.setRequestMethod("POST");c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setDoOutput(true);
    c.setRequestProperty("Content-Type","application/json");
    c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);
    // Supabase publishable keys belong in the apikey header, not as a Bearer JWT.
    if(bearer!=null&&!bearer.isEmpty())c.setRequestProperty("Authorization","Bearer "+bearer);
    try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
    int code=c.getResponseCode();
    InputStream in=code>=200&&code<300?c.getInputStream():c.getErrorStream();
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;
    if(in!=null)while((n=in.read(buf))!=-1)bytes.write(buf,0,n);
    String response=new String(bytes.toByteArray(),StandardCharsets.UTF_8);
    c.disconnect();
    if(code<200||code>=300){
      String detail="";
      try{
        JSONObject error=new JSONObject(response);
        detail=error.optString("msg");
        if(detail.isEmpty())detail=error.optString("error_description");
        if(detail.isEmpty())detail=error.optString("message");
        if(detail.isEmpty())detail=error.optString("error");
      }catch(Exception ignored){}
      if(detail.isEmpty())detail="The authentication service rejected the request.";
      detail=detail.replaceAll("\\s+"," ").trim();
      if(detail.length()>150)detail=detail.substring(0,150);
      throw new IOException("HTTP "+code+": "+detail);
    }
    if(response.trim().isEmpty())throw new IOException("Empty response from authentication service.");
    return new JSONObject(response);
  }
  private void renewSession(){
    if(refresh.isEmpty()){session.edit().clear().apply();login();return;}
    IO.execute(()->{try{
      JSONObject b=new JSONObject();b.put("refresh_token",refresh);
      JSONObject r=post("/auth/v1/token?grant_type=refresh_token",b,null);
      String a=r.optString("access_token"),rr=r.optString("refresh_token");JSONObject authUser=r.optJSONObject("user");String uid=authUser==null?"":authUser.optString("id");if(uid.isEmpty())uid=userId();if(a.isEmpty()||rr.isEmpty()||uid.isEmpty())throw new Exception("No complete renewed session");final String savedUid=uid;
      runOnUiThread(()->{token=a;refresh=rr;session.edit().putString("access_token",a).putString("refresh_token",rr).putString("user_id",savedUid).apply();showPage();});
    }catch(Exception e){runOnUiThread(()->{session.edit().clear().apply();token="";refresh="";login();});}});
  }
  private void signOut(){
    IO.execute(()->{try{HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.SUPABASE_URL+"/auth/v1/logout").openConnection();c.setRequestMethod("POST");c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);c.setRequestProperty("Authorization","Bearer "+token);c.getResponseCode();c.disconnect();}catch(Exception ignored){}
      runOnUiThread(()->{session.edit().clear().apply();token="";refresh="";email="";login();});});
  }
  @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults){
    super.onRequestPermissionsResult(requestCode,permissions,grantResults);
    if(requestCode==9101 && grantResults.length>0 && grantResults[0]==android.content.pm.PackageManager.PERMISSION_GRANTED){
      UpdateNotifier.start(this,isMessenger()?"suhasmessenger-latest":"suhasnet-latest",appName());
    }
  }
  @Override public void onBackPressed(){if(!isMessenger()&&!page.equals("Home")){page="Home";showPage();}else super.onBackPressed();}
}

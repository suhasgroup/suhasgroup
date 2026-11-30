package com.suhas.nativeapp;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.*;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
  private final ExecutorService io=Executors.newSingleThreadExecutor();
  private String accessToken="", userId="", activeConversation="";
  private LinearLayout root, body, header;
  private EditText emailBox, passBox, recipientBox, messageBox;
  private String page="home";
  private android.content.SharedPreferences vault;

  @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().setStatusBarColor(0xff082b66);getWindow().setNavigationBarColor(0xff082b66);
    try { MasterKey mk=new MasterKey.Builder(this).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
      vault=EncryptedSharedPreferences.create(this,"suhas_native_session",mk,EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
      accessToken=vault.getString("access",""); userId=vault.getString("uid","");
    } catch(Exception e){vault=getSharedPreferences("native_session",MODE_PRIVATE);}
    if(!accessToken.isEmpty()&&!userId.isEmpty()) showShell(); else showLogin();
  }

  private void showLogin(){
    root=new LinearLayout(this);root.setOrientation(1);root.setPadding(28,36,28,24);root.setGravity(Gravity.CENTER_VERTICAL);root.setBackgroundColor(0xfff3f6fb);setContentView(root);
    TextView brand=txt(BuildConfig.APP_NAME,30,true,0xff0a2e67);root.addView(brand);
    TextView sub=txt("Sign in with your SUHAS account",15,false,0xff58677d);root.addView(sub);
    emailBox=field("Email address");root.addView(emailBox,matchWrap());
    passBox=field("Password");passBox.setInputType(129);LinearLayout.LayoutParams pp=matchWrap();pp.topMargin=12;root.addView(passBox,pp);
    Button login=button("Sign in");LinearLayout.LayoutParams bp=matchWrap();bp.topMargin=18;root.addView(login,bp);
    TextView hint=txt("Your login is securely checked with SUHAS Supabase authentication.",12,false,0xff66758b);LinearLayout.LayoutParams hp=matchWrap();hp.topMargin=16;root.addView(hint,hp);
    login.setOnClickListener(v->{String em=emailBox.getText().toString().trim().toLowerCase(java.util.Locale.ROOT),pw=passBox.getText().toString();if(em.isEmpty()||pw.isEmpty()){toast("Enter email and password");return;}login.setEnabled(false);login.setText("Signing in…");io.execute(()->{try{JSONObject r=request("POST","/auth/v1/token?grant_type=password",new JSONObject().put("email",em).put("password",pw),null);JSONObject signedInUser=r.optJSONObject("user");String a=r.optString("access_token"),u=signedInUser==null?"":signedInUser.optString("id","");if(a.isEmpty()||u.isEmpty())throw new IOException("Login response did not contain a valid session.");runOnUiThread(()->{accessToken=a;userId=u;vault.edit().putString("access",a).putString("uid",u).apply();showShell();});}catch(Exception e){runOnUiThread(()->{login.setEnabled(true);login.setText("Sign in");toast(message(e));});}});});
  }

  private void showShell(){
    root=new LinearLayout(this);root.setOrientation(1);root.setBackgroundColor(0xfff3f6fb);setContentView(root);
    header=new LinearLayout(this);header.setGravity(Gravity.CENTER_VERTICAL);header.setPadding(18,14,18,14);header.setBackgroundColor(0xffffffff);root.addView(header,new LinearLayout.LayoutParams(-1,-2));
    body=new LinearLayout(this);body.setOrientation(1);ScrollView scroll=new ScrollView(this);scroll.addView(body);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
    LinearLayout nav=new LinearLayout(this);nav.setBackgroundColor(0xffffffff);nav.setPadding(4,8,4,8);root.addView(nav,new LinearLayout.LayoutParams(-1,-2));
    String[] labels=BuildConfig.APP_KIND.equals("messenger")?new String[]{"Chats","New chat","SuhasNet","Profile"}:new String[]{"Home","Network","Messages","Profile"};
    String[] keys=BuildConfig.APP_KIND.equals("messenger")?new String[]{"chats","new","net","profile"}:new String[]{"home","network","messages","profile"};
    for(int i=0;i<labels.length;i++){final String k=keys[i];Button b=button(labels[i]);b.setTextSize(12);b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xffffffff));b.setTextColor(0xff164b91);nav.addView(b,new LinearLayout.LayoutParams(0,-2,1));b.setOnClickListener(v->openPage(k));}
    openPage(BuildConfig.APP_KIND.equals("messenger")?"chats":"home");
  }

  private void openPage(String p){page=p;header.removeAllViews();body.removeAllViews();
    TextView title=txt(BuildConfig.APP_NAME,20,true,0xff0a2e67);header.addView(title,new LinearLayout.LayoutParams(0,-2,1));
    Button out=button("Sign out");out.setTextSize(12);header.addView(out);out.setOnClickListener(v->{vault.edit().clear().apply();accessToken="";userId="";showLogin();});
    if(p.equals("home")||p.equals("network"))loadFeed();
    else if(p.equals("messages")||p.equals("chats"))loadChats();
    else if(p.equals("new"))newChatForm();
    else if(p.equals("net")){card("SuhasNet","Open your professional network app.");Button b=button("Open SuhasNet");body.addView(b);b.setOnClickListener(v->launchPeer());}
    else if(p.equals("profile")){card("Your account","Signed in successfully. Your account data is protected by Supabase access policies.");}
  }

  private void loadFeed(){
    card("SuhasNet Feed","Native Android feed screen");
    if(BuildConfig.APP_KIND.equals("net")){
      EditText post=field("Share an update…");body.addView(post,matchWrap());Button send=button("Publish post");body.addView(send);send.setOnClickListener(v->{String val=post.getText().toString().trim();if(val.isEmpty())return;send.setEnabled(false);io.execute(()->{try{request("POST","/rest/v1/suhas_posts",new JSONObject().put("user_id",userId).put("content",val).put("audience","public"),"return=minimal");runOnUiThread(()->{post.setText("");send.setEnabled(true);toast("Post published");loadFeed();});}catch(Exception e){runOnUiThread(()->{send.setEnabled(true);toast(message(e));});}});});
    }
    TextView loading=txt("Loading updates…",14,false,0xff68778b);body.addView(loading);
    io.execute(()->{try{JSONArray rows=requestArray("GET","/rest/v1/suhas_posts?select=id,user_id,content,created_at&order=created_at.desc&limit=30",null);runOnUiThread(()->{body.removeView(loading);if(rows.length()==0)card("No updates yet","New posts from your SUHAS network will appear here.");for(int i=0;i<rows.length();i++){JSONObject o=rows.optJSONObject(i);card("Suhas Net member",o.optString("content",""));}});}catch(Exception e){runOnUiThread(()->{loading.setText("Could not load feed: "+message(e));});}});
  }

  private void loadChats(){
    card("Messages","Your SuhasNet and SuhasMessenger conversations");
    if(BuildConfig.APP_KIND.equals("net")){Button b=button("Open SuhasMessenger");body.addView(b);b.setOnClickListener(v->launchPeer());}
    else {recipientBox=field("Recipient user ID (UUID)");body.addView(recipientBox,matchWrap());Button start=button("Start conversation");body.addView(start);start.setOnClickListener(v->startConversation(recipientBox.getText().toString().trim()));}
    TextView status=txt("Loading conversations…",13,false,0xff66758b);body.addView(status);
    io.execute(()->{try{JSONArray memberships=requestArray("GET","/rest/v1/suhas_conversation_members?select=conversation_id&user_id=eq."+enc(userId),null);runOnUiThread(()->{body.removeView(status);if(memberships.length()==0)card("No conversations","Start a new chat to message another SuhasNet member.");else for(int i=0;i<memberships.length();i++){String id=memberships.optJSONObject(i).optString("conversation_id");Button b=button("Open conversation  "+id.substring(0,Math.min(8,id.length())));body.addView(b);b.setOnClickListener(v->openConversation(id));}});}catch(Exception e){runOnUiThread(()->status.setText("Could not load chats: "+message(e)));}});
  }

  private void newChatForm(){card("New conversation","Enter the recipient's account UUID to start a private chat.");recipientBox=field("Recipient user ID");body.addView(recipientBox,matchWrap());Button b=button("Start chat");body.addView(b);b.setOnClickListener(v->startConversation(recipientBox.getText().toString().trim()));}
  private void startConversation(String other){
    if(!other.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")||other.equals(userId)){toast("Enter a valid different user UUID");return;}
    io.execute(()->{try{JSONArray mine=requestArray("GET","/rest/v1/suhas_conversation_members?select=conversation_id&user_id=eq."+enc(userId),null);String found="";for(int i=0;i<mine.length();i++){String id=mine.getJSONObject(i).getString("conversation_id");JSONArray peers=requestArray("GET","/rest/v1/suhas_conversation_members?select=user_id&conversation_id=eq."+enc(id)+"&user_id=eq."+enc(other),null);if(peers.length()>0){found=id;break;}}
      if(found.isEmpty()){JSONArray c=requestArray("POST","/rest/v1/suhas_conversations",new JSONArray().put(new JSONObject().put("created_by",userId)),"return=representation");found=c.getJSONObject(0).getString("id");requestArray("POST","/rest/v1/suhas_conversation_members",new JSONArray().put(new JSONObject().put("conversation_id",found).put("user_id",userId)).put(new JSONObject().put("conversation_id",found).put("user_id",other)),"return=minimal");}
      String id=found;runOnUiThread(()->openConversation(id));
    }catch(Exception e){runOnUiThread(()->toast(message(e)));}});
  }

  private void openConversation(String id){
    activeConversation=id;body.removeAllViews();card("Conversation","Native chat");
    TextView msgs=txt("Loading messages…",14,false,0xff68778b);body.addView(msgs);
    messageBox=field("Write a message…");body.addView(messageBox,matchWrap());Button send=button("Send");body.addView(send);send.setOnClickListener(v->{String value=messageBox.getText().toString().trim();if(value.isEmpty())return;send.setEnabled(false);io.execute(()->{try{request("POST","/rest/v1/suhas_messages",new JSONObject().put("conversation_id",activeConversation).put("sender_id",userId).put("body",value),"return=minimal");runOnUiThread(()->{messageBox.setText("");send.setEnabled(true);refreshMessages(msgs);});}catch(Exception e){runOnUiThread(()->{send.setEnabled(true);toast(message(e));});}});});refreshMessages(msgs);
  }
  private void refreshMessages(TextView target){String id=activeConversation;io.execute(()->{try{JSONArray a=requestArray("GET","/rest/v1/suhas_messages?select=sender_id,body,created_at&conversation_id=eq."+enc(id)+"&order=created_at.asc&limit=100",null);StringBuilder sb=new StringBuilder();for(int i=0;i<a.length();i++){JSONObject o=a.getJSONObject(i);sb.append(o.optString("sender_id").equals(userId)?"You: ":"Member: ").append(o.optString("body")).append("\n\n");}String result=sb.length()==0?"No messages yet.":sb.toString();runOnUiThread(()->target.setText(result));}catch(Exception e){runOnUiThread(()->target.setText("Unable to load messages: "+message(e)));}});}

  private void launchPeer(){try{Intent i=getPackageManager().getLaunchIntentForPackage(BuildConfig.PEER_APP_ID);if(i==null){new AlertDialog.Builder(this).setTitle("SuhasMessenger not installed").setMessage("Install the separate SuhasMessenger Android app to continue.").setPositiveButton("OK",null).show();}else{ i.putExtra("suhas_user_id",userId);startActivity(i);}}catch(Exception e){toast("Could not open the other app");}}
  private JSONObject request(String method,String path,JSONObject data,String prefer)throws Exception{String s=http(method,path,data==null?null:data.toString(),prefer);return s.trim().isEmpty()?new JSONObject():new JSONObject(s);}
  private JSONArray requestArray(String method,String path,Object data,String prefer)throws Exception{String s=http(method,path,data==null?null:data.toString(),prefer);return s.trim().isEmpty()?new JSONArray():new JSONArray(s);}
  private JSONArray requestArray(String method,String path,Object data)throws Exception{return requestArray(method,path,data,null);}
  private String http(String method,String path,String data,String prefer)throws Exception{
    URL url=new URL(BuildConfig.SUPABASE_URL+path);HttpURLConnection c=(HttpURLConnection)url.openConnection();c.setRequestMethod(method);c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setRequestProperty("apikey",BuildConfig.SUPABASE_PUBLISHABLE_KEY);c.setRequestProperty("Accept","application/json");if(!accessToken.isEmpty())c.setRequestProperty("Authorization","Bearer "+accessToken);if(data!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");if(prefer!=null)c.setRequestProperty("Prefer",prefer);try(OutputStream os=c.getOutputStream()){os.write(data.getBytes(StandardCharsets.UTF_8));}}
    int code=c.getResponseCode();InputStream is=code>=200&&code<300?c.getInputStream():c.getErrorStream();ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;while((n=is.read(buf))>0)out.write(buf,0,n);String response=out.toString("UTF-8");c.disconnect();if(code<200||code>=300)throw new IOException("Server "+code+": "+response);return response;
  }
  private String enc(String s)throws Exception{return java.net.URLEncoder.encode(s,"UTF-8");}
  private void card(String title,String text){LinearLayout box=new LinearLayout(this);box.setOrientation(1);box.setPadding(16,14,16,14);box.setBackgroundColor(0xffffffff);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.setMargins(12,8,12,4);body.addView(box,p);TextView h=txt(title,16,true,0xff173d70);box.addView(h);TextView t=txt(text,14,false,0xff26364c);LinearLayout.LayoutParams tp=matchWrap();tp.topMargin=7;box.addView(t,tp);}
  private EditText field(String hint){EditText e=new EditText(this);e.setSingleLine(true);e.setTextSize(15);e.setHint(hint);e.setPadding(14,8,14,8);e.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff9bb2d0));return e;}
  private Button button(String text){Button b=new Button(this);b.setText(text);b.setAllCaps(false);b.setTextColor(0xff0b3d7a);return b;}
  private TextView txt(String s,int size,boolean bold,int color){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);t.setPadding(0,6,0,6);return t;}
  private LinearLayout.LayoutParams matchWrap(){return new LinearLayout.LayoutParams(-1,-2);}
  private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
  private String message(Exception e){String s=e.getMessage();return s==null?"Unexpected error":s;}
  @Override protected void onDestroy(){io.shutdown();super.onDestroy();}
}

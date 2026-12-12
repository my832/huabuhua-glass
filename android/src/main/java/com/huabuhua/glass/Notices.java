package com.huabuhua.glass;
import android.app.*;
import android.content.*;
import android.os.Build;
import java.util.Calendar;
import org.json.*;

public final class Notices extends BroadcastReceiver {
    static final String CHANNEL="ledger16";
    static final String[] TEXT={"","今天的收支记好了吗？","有心愿结束了冷静期","本月支出已达到预算的 80%"};
    static boolean allowed(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        if(Build.VERSION.SDK_INT>=26){
            n.createNotificationChannel(new NotificationChannel(CHANNEL,"账本提醒",3));
            if(n.getNotificationChannel(CHANNEL).getImportance()==0)return false;
        }
        return Build.VERSION.SDK_INT<24||n.areNotificationsEnabled();
    }
    static void post(Context c,int id){
        if(!allowed(c))return;
        Intent launch=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification.Builder b=new Notification.Builder(c);
        if(Build.VERSION.SDK_INT>=26)b.setChannelId(CHANNEL);
        c.getSystemService(NotificationManager.class).notify(id,b.setSmallIcon(R.drawable.notice)
            .setContentTitle("花不花").setContentText(TEXT[id]).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c,0,launch,PendingIntent.FLAG_IMMUTABLE)).build());
    }
    static void alarm(Context c,int id,long when){
        AlarmManager a=c.getSystemService(AlarmManager.class);
        Intent i=new Intent(c,Notices.class).putExtra("id",id);
        PendingIntent p=PendingIntent.getBroadcast(c,id,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        if(when<=0)a.cancel(p);else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,p);
    }
    static void plan(Context c,String raw){
        SharedPreferences s=c.getSharedPreferences("alerts",0);
        try{
            JSONObject o=new JSONObject(raw);
            s.edit().putString("config",raw).apply();
            String daily=o.optString("daily"),limit=o.optString("limit");
            long now=System.currentTimeMillis(),next=0;
            if(daily.matches("[0-9]{2}:[0-9]{2}")){
                Calendar t=Calendar.getInstance();
                t.set(Calendar.HOUR_OF_DAY,Integer.parseInt(daily.substring(0,2)));
                t.set(Calendar.MINUTE,Integer.parseInt(daily.substring(3)));
                t.set(Calendar.SECOND,0);
                t.set(Calendar.MILLISECOND,0);
                if(t.getTimeInMillis()<=now)t.add(Calendar.DATE,1);
                next=t.getTimeInMillis();
            }
            alarm(c,1,next);
            JSONArray due=o.optJSONArray("due");
            next=0;
            if(due!=null)for(int k=0;k<due.length();k++)if(due.optLong(k)>now){next=due.optLong(k);break;}
            alarm(c,2,next);
            if(!limit.isEmpty()&&!limit.equals(s.getString("last",""))&&allowed(c)){
                post(c,3);s.edit().putString("last",limit).apply();
            }
        }catch(JSONException ignored){}
    }
    public void onReceive(Context c,Intent i){
        int id=i.getIntExtra("id",0);
        if(id==1||id==2)post(c,id);
        plan(c,c.getSharedPreferences("alerts",0).getString("config","{}"));
    }
}

using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

class Tray : ApplicationContext {
    readonly NotifyIcon icon=new NotifyIcon();
    readonly ContextMenuStrip menu=new ContextMenuStrip();
    readonly ToolStripMenuItem title, connection, count, mute;
    readonly Icon normal=Robot(Color.Aquamarine), attention=Robot(Color.Gold);
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr handle);
    static Icon Robot(Color color){
        using(var b=new Bitmap(32,32))
        using(var g=Graphics.FromImage(b))
        using(var paint=new SolidBrush(color)){
            g.FillRectangle(Brushes.MidnightBlue,0,8,32,22);
            g.FillRectangle(paint,14,2,4,7);
            g.FillRectangle(Brushes.Tomato,12,0,8,5);
            g.FillRectangle(paint,2,9,28,19);
            g.FillRectangle(Brushes.MidnightBlue,5,12,22,12);
            g.FillRectangle(paint,9,15,4,6);
            g.FillRectangle(paint,19,15,4,6);
            var h=b.GetHicon();
            try{return (Icon)Icon.FromHandle(h).Clone();}finally{DestroyIcon(h);}
        }
    }
    static void Send(string cmd){Console.WriteLine(cmd);Console.Out.Flush();}
    ToolStripMenuItem Add(string text,string command){
        var item=new ToolStripMenuItem(text);
        if(command!=null)item.Click+=(s,e)=>Send(command);
        else item.Enabled=false;
        menu.Items.Add(item);
        return item;
    }
    Tray(){
        title=Add("iBuddy",null);
        connection=Add("正在连接…",null);count=Add("会话",null);
        menu.Items.Add(new ToolStripSeparator());
        Add("打开像素办公室","office");
        Add("设备与电脑设置","settings");
        mute=Add("静音","mute");
        menu.Items.Add(new ToolStripSeparator());
        Add("退出 iBuddy","quit");
        icon.Icon=normal;icon.ContextMenuStrip=menu;icon.Text="iBuddy";
        icon.DoubleClick+=(s,e)=>Send("office");
        icon.Visible=true;
        var handle=menu.Handle;
        var reader=new Thread(Read){IsBackground=true};
        reader.Start();
        Send("ready");
    }
    void Read(){
        string line;
        while((line=Console.ReadLine())!=null){
            string[] fields=line.Split('\t');
            if(fields.Length==5)menu.BeginInvoke(new Action<string[]>(Update),new object[]{fields});
        }
        menu.BeginInvoke(new Action(ExitThread));
    }
    void Update(string[] f){
        title.Text=f[4];connection.Text=f[0];count.Text=f[1];
        mute.Available=f[2]!="-";mute.Checked=f[2]=="1";
        icon.Icon=f[3]=="0"?normal:attention;
        string tip="iBuddy\n"+f[0]+"\n"+f[1];
        icon.Text=tip.Substring(0,Math.Min(63,tip.Length));
    }
    protected override void ExitThreadCore(){
        icon.Visible=false;icon.Dispose();menu.Dispose();
        normal.Dispose();attention.Dispose();base.ExitThreadCore();
    }
    [STAThread] static void Main(){
        Console.SetIn(new System.IO.StreamReader(Console.OpenStandardInput(),Encoding.UTF8));
        Console.SetOut(new System.IO.StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true});
        Application.EnableVisualStyles();Application.Run(new Tray());
    }
}

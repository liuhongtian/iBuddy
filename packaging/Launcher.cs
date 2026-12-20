using System;
using System.Diagnostics;
using System.Net;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using System.Management;

class Launcher {
    static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Node=Path.Combine(Root,"node.exe");
    const string Url="http://127.0.0.1:17321";
    static Process Run(string args){
        return Process.Start(new ProcessStartInfo(Node,args){
            WorkingDirectory=Root,UseShellExecute=false,CreateNoWindow=true
        });
    }
    static bool Ready(){
        try{
            var req=(HttpWebRequest)WebRequest.Create(Url+"/settings");
            req.Proxy=null;req.Timeout=600;
            using(var res=req.GetResponse())
            using(var reader=new StreamReader(res.GetResponseStream()))
                return reader.ReadToEnd().Contains("\"peers\":");
        }catch{return false;}
    }
    static void Stop(){
        foreach(var p in Process.GetProcessesByName("node")){
            try{
                if(String.Equals(p.MainModule.FileName,Node,StringComparison.OrdinalIgnoreCase)){
                    using(var query=new ManagementObjectSearcher("SELECT CommandLine FROM Win32_Process WHERE ProcessId="+p.Id)){
                        foreach(ManagementObject item in query.Get())
                            if(Convert.ToString(item["CommandLine"]).Contains("desktop/server.mjs")){
                                p.Kill();p.WaitForExit(4000);
                            }
                    }
                }
            }catch(System.ComponentModel.Win32Exception){}catch(InvalidOperationException){}
        }
    }
    [STAThread]
    static int Main(string[] args){
        string action=args.Length==0?"":args[0];
        try{
            if(action=="stop"){Stop();return 0;}
            if(action=="hooks"){
                if(MessageBox.Show("为已检测到的智能体添加状态适配器？会在修改前备份配置。","iBuddy",MessageBoxButtons.YesNo)!=DialogResult.Yes)return 0;
                var setup=Run("integrations/setup.mjs --existing --installer");
                setup.WaitForExit();
                if(setup.ExitCode!=0)throw new Exception("请检查智能体配置格式或已有插件。");
                MessageBox.Show("请重启智能体，并在 Codex 的 /hooks 中审核新增项。","iBuddy");
                return 0;
            }
            if(!Ready()){
                bool peer=File.Exists(Path.Combine(Root,"peer.flag"));
                var p=Run("desktop/server.mjs"+(peer?" --peer-only":""));
                for(int i=0;i<45&&!Ready()&&!p.HasExited;i++)Thread.Sleep(200);
                if(!Ready())throw new Exception("无法启动，请检查本机端口 17321 和用户目录下的 .ibuddy 配置。");
            }
            Process.Start(new ProcessStartInfo(Url+(action=="office"?"/":"/network")){UseShellExecute=true});
            return 0;
        }catch(Exception e){
            if(action!="stop")MessageBox.Show(e.Message,"iBuddy",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            return 1;
        }
    }
}

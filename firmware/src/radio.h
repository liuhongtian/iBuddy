#pragma once
#include <rpcWiFi.h>
#include "secure.h"
#include <WiFiUdp.h>
#include <erpc/erpc_port.h>
#include <erpc/rpc_system.h>
#include <FlashStorage_SAMD.h>

struct Settings {
  uint8_t mode; // 0 auto, 1 USB, 2 Wi-Fi
  char ssid[32], password[64], psk[33];
  uint8_t host[4];
  uint8_t marker, checksum;
};
static_assert(sizeof(Settings)==136,"settings wire format");
FlashStorage(saved,Settings);
Settings cfg={},incoming={};
static_assert(sizeof(_datasaved)>=8192,"SAMD51 flash erase block");
bool validConfig(const Settings &s){
  uint8_t sum=0;
  for(unsigned i=0;i<sizeof(s)-1;i++)sum+=((const uint8_t*)&s)[i];
  return s.marker==0xB2 && s.checksum==sum && s.mode<3 && !s.ssid[31] &&
    !s.password[63] && !s.psk[32] && (!s.ssid[0] ? (s.mode!=2||s.psk[0]=='K') : strlen(s.psk)==32);
}
ScreenClient radio;
WiFiUDP discovery;
bool linked=false,discovering=false;
uint32_t attempted=0,radioByte=0,lastSignal=0,lastUsb=0;
int decoded=0,configPos=-1;
void show(bool wireless);
void screenMessage(const char* text){
  if(Serial.dtr()){Serial.print("NET ");Serial.println(text);}
  lcd.fillScreen(TFT_BLACK);lcd.setTextColor(TFT_CYAN,TFT_BLACK);
  lcd.drawCentreString("iBuddy",160,78,4);
  lcd.drawCentreString(text,160,130,2);
}
void stopRadio(){
  if(linked)radio.stop();
  if(discovering)discovery.stop();
  linked=discovering=false;decoded=0;
}
void capabilities(){
  Serial.print("CAP2 ");Serial.print(cfg.mode);Serial.print(" ");Serial.println(cfg.ssid[0]?1:0);
}
void configuration(int c){
  ((uint8_t*)&incoming)[configPos++]=c;
  if(configPos!=sizeof(incoming))return;
  configPos=-1;
  if(!validConfig(incoming)){Serial.println("BADCFG");return;}
  if(!incoming.ssid[0] && incoming.psk[0]=='K'){
    if(!cfg.ssid[0]&&incoming.mode==2){Serial.println("BADCFG");return;}
    const uint8_t mode=incoming.mode;
    incoming=cfg;incoming.mode=mode;incoming.marker=0xB2;incoming.checksum=0;
    for(unsigned i=0;i<sizeof(incoming)-1;i++)incoming.checksum+=((uint8_t*)&incoming)[i];
  }
  stopRadio();
  if(memcmp(&cfg,&incoming,sizeof(cfg))){
    saved.write(incoming);
    saved.read(cfg);
    if(memcmp(&cfg,&incoming,sizeof(cfg))){cfg={};Serial.println("BADCFG");return;}
  }
  incoming={};
  attempted=0;
  capabilities();
  Serial.println("SAVED");
  if(cfg.mode==2)screenMessage("Connecting to Wi-Fi");
  if(cfg.mode==1||!cfg.ssid[0])WiFi.disconnect(true,true);
  else if(WiFi.status()==WL_CONNECTED)WiFi.disconnect();
}
void joinHub(IPAddress ip){
  if(discovering)discovery.stop();
  discovering=false;
  screenMessage("Pairing with computer");
  int result=radio.connect(ip,cfg.psk);
  if(result){
    if(Serial.dtr()){Serial.print("NET TLS ");Serial.println(result);}
    radio.stop();screenMessage("Hub unavailable - retrying");return;
  }
  linked=true;decoded=0;radioByte=millis();lastSignal=0;
}
void wireless(){
  const uint32_t now=millis();
  if(!cfg.ssid[0]||cfg.mode==1||pos>=0||configPos>=0||
     (cfg.mode==0&&(now<3000||(lastUsb&&now-lastUsb<2800))))return;
  if(linked){
    if(now-radioByte>6500){stopRadio();return;}
    if(!lastSignal || now-lastSignal>5000){
      lastSignal=now;
      char level[24];snprintf(level,sizeof(level),"RSSI %d\n",int(WiFi.RSSI()));
      radio.print(level);
    }
    uint8_t buffer[1024];
    int n=radio.read(buffer,sizeof(buffer));
    if(n<0){stopRadio();return;}
    if(n<=0)return;
    radioByte=millis();
    for(int i=0;i<n;i++){
      uint8_t b=buffer[i];
      if(decoded<65)frame[decoded++]=b;
      else{
        int count=1+(b>>5);
        if(decoded+count>SIZE){stopRadio();return;}
        memset(frame+decoded,b&31,count);decoded+=count;
      }
      if(decoded==SIZE){show(true);decoded=0;}
    }
    return;
  }
  if(discovering){
    if(discovery.parsePacket()){
      char reply[9]={};
      if(discovery.read(reply,8)==8&&!memcmp(reply,"IBUDDY2!",8)){
        joinHub(discovery.remoteIP());return;
      }
    }
    if(now-attempted>3500)stopRadio();
    return;
  }
  if(attempted && now-attempted<5500)return;
  attempted=now;
  if(WiFi.status()!=WL_CONNECTED){
    screenMessage("Connecting to Wi-Fi");
    if(WiFi.begin(cfg.ssid,cfg.password)!=WL_CONNECTED){
      screenMessage("Check Wi-Fi - retrying");return;
    }
  }
  attempted=millis();
  if(cfg.host[0]){joinHub(IPAddress(cfg.host));return;}
  screenMessage("Finding iBuddy hub");
  if(!discovery.begin(17325))return;
  discovering=true;
  discovery.beginPacket(IPAddress(255,255,255,255),17324);
  discovery.print("IBUDDY2?");
  discovery.endPacket();
}

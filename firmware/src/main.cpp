#include <Arduino.h>
#include <TFT_eSPI.h>

TFT_eSPI lcd;
constexpr int SIZE = 1 + 64 + 160*120;
uint8_t frame[SIZE];
uint16_t line[640];
const uint8_t pins[]={WIO_KEY_A,WIO_KEY_B,WIO_KEY_C,WIO_5S_LEFT,WIO_5S_RIGHT,WIO_5S_UP,WIO_5S_DOWN,WIO_5S_PRESS};
const char *keys[]={"home","detail","mute","left","right","up","down","detail"};
uint32_t lastByte,lastGood;
int pos=-1;
bool online=false;
uint8_t check;

#include "radio.h"
void standby(){
  lcd.fillScreen(TFT_BLACK);
  lcd.setTextColor(TFT_CYAN,TFT_BLACK);
  lcd.drawCentreString("iBuddy",160,78,4);
  lcd.drawCentreString("Waiting for USB service",160,130,2);
}
void setup(){
  Serial.begin(115200);
  for(auto pin:pins) pinMode(pin,INPUT_PULLUP);
  pinMode(WIO_BUZZER,OUTPUT);
  lcd.begin(); lcd.setRotation(3); lcd.setSwapBytes(true);
  saved.read(cfg);if(!validConfig(cfg))cfg={};
  standby();
}
void show(bool wireless){
  uint16_t pal[32];
  for(int i=0;i<32;i++)pal[i]=frame[1+2*i]|(frame[2+2*i]<<8);
  for(int y=0;y<120;y++){
    for(int x=0;x<160;x++){
      uint16_t c=pal[frame[65+160*y+x]&31];
      int j=x*2;
      line[j]=line[j+1]=line[j+320]=line[j+321]=c;
    }
    lcd.pushImage(0,y*2,320,2,line);
  }
  // tone() already drives a full square wave. Use higher, longer alerts.
  switch(frame[0]){
    case 1: tone(WIO_BUZZER,3520,180); break; // done
    case 2: tone(WIO_BUZZER,4000,240); break; // waiting
    case 3: tone(WIO_BUZZER,2960,300); break; // error
  }
  lastGood=millis();online=true;
  if(wireless)radio.print("ACK\n");
  else Serial.print("ACK\n");
}
void loop(){
  uint32_t now=millis();
  if(online && now-lastGood>3500){online=false;standby();}
  if(now-lastByte>1500){pos=-1;configPos=-1;}
  if(!Serial.dtr()){pos=-1;configPos=-1;}
  
  static uint32_t poll;
  static bool held[8];
  if(now-poll>=35){
    poll=now;
    for(int i=0;i<8;i++){
      bool pressed=digitalRead(pins[i])==LOW;
      if(pressed&&!held[i]){if(linked)radio.println(keys[i]);else if(Serial.dtr())Serial.println(keys[i]);}
      held[i]=pressed;
    }
  }
  while(Serial.dtr()&&Serial.available()){
    int data=Serial.read();
    if(data<0)break;
    lastByte=millis();
    if(configPos>=0){configuration(data);continue;}
    if(pos<0){
      if(data=='?'){Serial.print("IBUDDY1\n");capabilities();}
      if(data=='V'){
        char *version=rpc_system_version();
        Serial.print("RTL ");Serial.println(version?version:"unavailable");
        if(version)erpc_free(version);
      }
      if(data==254)configPos=0;
      if(data==255 && cfg.mode!=2){stopRadio();lastUsb=millis();pos=0;check=0;}
    }else if(pos<SIZE){
      frame[pos++]=data;
      check+=data;
    }else{
      pos=-1;
      if(data==check)show(false);
      else Serial.println("NAK");
    }
  }
  wireless();
  delay(1);
}

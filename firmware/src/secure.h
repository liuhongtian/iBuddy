#pragma once
#include <WiFiClient.h>
#define MBEDTLS_CONFIG_FILE "ibuddy_tls.h"
#include <mbedtls/ssl.h>

// Keep the TLS session on the SAMD51. The RTL8720 only handles TCP.
class ScreenClient : public Print {
  WiFiClient tcp;
  mbedtls_ssl_context ssl{};
  mbedtls_ssl_config config{};
  bool ready=false;
  static int randomBytes(void*,unsigned char* out,size_t len){
    MCLK->APBCMASK.reg|=MCLK_APBCMASK_TRNG;
    TRNG->CTRLA.reg=TRNG_CTRLA_ENABLE;
    auto start=millis();
    while(len){
      if(millis()-start>100)return -1;
      if(!TRNG->INTFLAG.bit.DATARDY)continue;
      uint32_t n=TRNG->DATA.reg;
      size_t take=len<4?len:4;
      memcpy(out,&n,take);out+=take;len-=take;
    }
    return 0;
  }
  static int sendData(void* ctx,const unsigned char* src,size_t n){
    auto& c=*(WiFiClient*)ctx;
    int sent=c.write(src,n>1024?1024:n);
    return sent>0?sent:MBEDTLS_ERR_SSL_INTERNAL_ERROR;
  }
  static int receiveData(void* ctx,unsigned char* dst,size_t n){
    auto& c=*(WiFiClient*)ctx;
    int avail=c.available();
    if(avail<=0)return MBEDTLS_ERR_SSL_WANT_READ;
    int got=c.read(dst,n<size_t(avail)?n:avail);
    return got>0?got:MBEDTLS_ERR_SSL_WANT_READ;
  }
public:
  void stop(){
    ready=false;
    mbedtls_ssl_free(&ssl);mbedtls_ssl_config_free(&config);tcp.stop();
  }
  int connect(IPAddress ip,const char* hex){
    static const int suites[]={MBEDTLS_TLS_PSK_WITH_AES_128_GCM_SHA256,0};
    if(!tcp.connect(ip,17323,900))return -1;
    mbedtls_ssl_init(&ssl);mbedtls_ssl_config_init(&config);
    int r=mbedtls_ssl_config_defaults(&config,MBEDTLS_SSL_IS_CLIENT,MBEDTLS_SSL_TRANSPORT_STREAM,MBEDTLS_SSL_PRESET_DEFAULT);
    if(r)return r;
    mbedtls_ssl_conf_ciphersuites(&config,suites);
    mbedtls_ssl_conf_rng(&config,randomBytes,nullptr);
    uint8_t key[16];
    for(int i=0;i<16;i++){
      char part[]={hex[2*i],hex[2*i+1],0};
      key[i]=strtoul(part,nullptr,16);
    }
    r=mbedtls_ssl_conf_psk(&config,key,sizeof(key),(const uint8_t*)"wio",3);
    if(r)return r;
    r=mbedtls_ssl_setup(&ssl,&config);
    if(r)return r;
    mbedtls_ssl_set_bio(&ssl,&tcp,sendData,receiveData,nullptr);
    uint32_t start=millis();
    do{
      r=mbedtls_ssl_handshake(&ssl);
      if(!r){ready=true;return 0;}
      delay(2);
    }while((r==MBEDTLS_ERR_SSL_WANT_READ||r==MBEDTLS_ERR_SSL_WANT_WRITE)&&millis()-start<6000);
    return r;
  }
  size_t write(uint8_t c) override {return write(&c,1);}
  size_t write(const uint8_t* p,size_t n) override {
    if(!ready)return 0;
    int sent=mbedtls_ssl_write(&ssl,p,n);
    if(sent<0)ready=false;
    return sent>0?sent:0;
  }
  int read(uint8_t* dst,size_t n){
    if(!ready)return -1;
    int r=mbedtls_ssl_read(&ssl,dst,n);
    if(r==MBEDTLS_ERR_SSL_WANT_READ||r==MBEDTLS_ERR_SSL_WANT_WRITE)return 0;
    return r>0?r:-1;
  }
};

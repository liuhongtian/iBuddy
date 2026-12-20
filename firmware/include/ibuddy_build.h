// Limit the PSK-only configuration to Mbed TLS C sources. Seeed RPC uses a separate C++ API.
#ifndef __cplusplus
#define MBEDTLS_CONFIG_FILE "ibuddy_tls.h"
#endif

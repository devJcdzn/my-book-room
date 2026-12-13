# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Antes de cada build iOS ou Android

Antes de iniciar qualquer build, informe ao usuário se o selo e os recursos Nookly+ estão liberados para todos (`BETA_UNLOCK_ALL` em `src/config/features.ts`) e se as compras estão habilitadas no perfil escolhido (`EXPO_PUBLIC_ENABLE_IAP`). Lembre que a versão final exige desligar a liberação geral, conferir as compras de coleções (`COLLECTION_IAP_ENABLED`) e validar compras, assinaturas e restauração no RevenueCat. Repita a conferência antes de promover um beta ou publicar uma atualização OTA em produção.

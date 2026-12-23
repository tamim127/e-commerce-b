import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { commerceConfig, type CommerceConfig } from "../catalog/commerce.config";
import { AdminMediaController, MediaFilesController } from "./media.controller";
import { MediaService } from "./media.service";
import { LocalDiskMediaStorage, MEDIA_STORAGE } from "./media-storage";

@Module({
  imports: [ConfigModule.forFeature(commerceConfig)],
  controllers: [AdminMediaController, MediaFilesController],
  providers: [
    MediaService,
    { provide: MEDIA_STORAGE, inject: [commerceConfig.KEY], useFactory: (cfg: CommerceConfig) => new LocalDiskMediaStorage(cfg.mediaRoot) },
  ],
  exports: [MediaService],
})
export class MediaModule {}

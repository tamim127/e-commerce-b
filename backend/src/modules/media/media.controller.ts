import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import type { Request, Response } from "express";
import { AppError, CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { ToNumber, Trim } from "../../common/transforms";
import { MAX_UPLOAD_BYTES, mimeForStoredName } from "./domain/image-sniff";
import { MediaService, type UploadedImage } from "./media.service";

class UploadMediaDto {
  @IsOptional() @Trim() @IsString() @MaxLength(200) alt?: string;
}
class MediaListQueryDto {
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}

@ApiTags("admin-media")
@ApiCookieAuth("kb_session")
@Controller("admin/media")
export class AdminMediaController {
  constructor(private readonly media: MediaService) {}

  @Post()
  @RequirePermissions("media:write")
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" }, alt: { type: "string" } } },
  })
  @ApiOperation({ summary: "Upload a JPEG/PNG/WebP image (checked by magic bytes, max 5 MB) -> { id, url }" })
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, parts: 10 } }))
  upload(
    @UploadedFile() file: UploadedImage | undefined,
    @Body() dto: UploadMediaDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.media.upload(file, dto.alt, user, req);
  }

  @Get()
  @RequirePermissions("media:write")
  list(@Query() q: MediaListQueryDto) {
    return this.media.list(q.page ?? 1, q.pageSize ?? 30);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("media:write")
  async remove(@Param("id", new ParseUUIDPipe()) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request): Promise<void> {
    await this.media.remove(id, user, req);
  }
}

/** Serves uploaded images at /media/<name> (no api prefix; the Next app rewrites /media/* here). */
@ApiTags("media")
@Controller("media")
export class MediaFilesController {
  constructor(private readonly media: MediaService) {}

  @Public()
  @Get(":file")
  async serve(@Param("file") file: string, @Res() res: Response): Promise<void> {
    const mime = mimeForStoredName(file);
    const opened = mime ? await this.media.open(file) : null;
    if (!mime || !opened) throw new AppError(404, "NOT_FOUND", "ছবিটি পাওয়া যায়নি");
    res.status(200);
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Length", String(opened.size));
    // Names are random and never reused, so the file is immutable.
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("ETag", `"${file}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    opened.stream.on("error", () => res.destroy());
    opened.stream.pipe(res);
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import type { CertificateFormat } from './certificates-render.service';
import {
  type CertificateTemplateFiles,
  CertificatesService,
} from './certificates.service';
import { UpsertCertificateTemplateDto } from './dto/upsert-certificate-template.dto';
import { AuditAction } from '@decorators/audit-action.decorator';

const DOWNLOAD_FORMATS: CertificateFormat[] = ['pdf', 'png', 'svg', 'docx'];

@ApiTags('Certificates')
@ApiBearerAuth()
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get()
  findMine(@Session() session: UserSession) {
    return this.certificatesService.findMine(session);
  }

  @ApiExcludeEndpoint()
  @Get('all')
  findAll(@Session() session: UserSession) {
    return this.certificatesService.findAll(session);
  }

  @ApiExcludeEndpoint()
  @Get('course/:courseId')
  findForCourse(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit?: number,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: string,
  ) {
    return this.certificatesService.findForCourse(courseId, session, {
      page,
      limit,
      sortBy,
      sortOrder,
    });
  }

  @ApiExcludeEndpoint()
  @Get('courses/:courseId/template')
  getTemplate(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.certificatesService.getTemplate(courseId, session);
  }

  @ApiExcludeEndpoint()
  @Put('courses/:courseId/template')
  @AuditAction({
    resource: 'certificates',
    action: 'template_updated',
    idParam: 'courseId',
    courseFrom: 'params.courseId',
  })
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'logo', maxCount: 1 },
      { name: 'signature', maxCount: 1 },
    ]),
  )
  upsertTemplate(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: UpsertCertificateTemplateDto,
    @UploadedFiles() files: CertificateTemplateFiles,
    @Session() session: UserSession,
  ) {
    return this.certificatesService.upsertTemplate(
      courseId,
      dto,
      files ?? {},
      session,
    );
  }

  @ApiExcludeEndpoint()
  @Get('courses/:courseId/eligible')
  findEligible(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.certificatesService.findEligible(courseId, session);
  }

  @ApiExcludeEndpoint()
  @Post('courses/:courseId/students/:studentId/issue')
  @AuditAction({
    resource: 'certificates',
    action: 'issue',
    idParam: 'studentId',
    courseFrom: 'params.courseId',
  })
  issue(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('studentId') studentId: string,
    @Session() session: UserSession,
  ) {
    return this.certificatesService.issueManually(courseId, studentId, session);
  }

  @Get(':uid/download')
  async download(
    @Param('uid') uid: string,
    @Query('format') format: string | undefined,
    @Session() session: UserSession,
    @Res() res: Response,
  ) {
    const chosen = (format ?? 'pdf') as CertificateFormat;
    if (!DOWNLOAD_FORMATS.includes(chosen)) {
      throw new BadRequestException(
        `format must be one of: ${DOWNLOAD_FORMATS.join(', ')}`,
      );
    }

    const { buffer, contentType, filename } =
      await this.certificatesService.download(uid, chosen, session);

    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }

  @AllowAnonymous()
  @Get('verify/:uid')
  verify(@Param('uid') uid: string) {
    return this.certificatesService.verify(uid);
  }
}

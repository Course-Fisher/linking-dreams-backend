import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';

import { TransactionsService } from './transactions.service';
import { CloudinaryService } from '../../../common/cloudinary/cloudinary.service';
import { TransactionsQueryDto } from './dto/transactions-query.dto';

@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  @Get('my')
  async findMyTransactions(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForStudent(session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.findOneForStudent(id, session);
  }

  @Get(':id/invoice')
  async getInvoice(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Res() res: Response,
  ) {
    const pdf = await this.transactionsService.getInvoicePdfForStudent(
      id,
      session,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="invoice-${id}.pdf"`,
      'Content-Length': pdf.length,
    });
    res.send(pdf);
  }

  @Post(':id/receipt')
  @UseInterceptors(FileInterceptor('file'))
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async uploadReceipt(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
    @Session() session: UserSession,
  ) {
    const transaction = await this.transactionsService.findOneForAdmin(id);
    this.transactionsService.assertOwnTransaction(transaction, session);

    const result = await this.cloudinary.upload(file, 'transaction-receipts', {
      type: 'authenticated',
    });

    await this.transactionsService.updateReceipt(id, {
      image: result.secureUrl,
      cloudinaryPublicId: result.publicId,
    });

    return {
      publicId: result.publicId,
      url: result.secureUrl,
    };
  }

  @Get(':id/receipt')
  async getReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const transaction = await this.transactionsService.findOneForAdmin(id);
    await this.transactionsService.assertCanAccessReceipt(transaction, session);

    if (!transaction.cloudinaryPublicId) {
      if (!transaction.image) {
        throw new NotFoundException('No receipt uploaded');
      }
      return { url: transaction.image };
    }

    const signedUrl = this.cloudinary.signUrl(transaction.cloudinaryPublicId, {
      expiresIn: 3600,
    });

    return {
      url: signedUrl,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    };
  }
}

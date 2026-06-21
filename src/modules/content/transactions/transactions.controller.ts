import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  NotFoundException,
  ForbiddenException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { TransactionsService } from './transactions.service';
import { CloudinaryService } from '../../../common/cloudinary/cloudinary.service';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';
import { AuthorizationService } from '../common/authorization.service';
import { TransactionsQueryDto } from './dto/transactions-query.dto';

@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly cloudinary: CloudinaryService,
    private readonly instructorContext: InstructorContextService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async findAll(
    @Query() query: TransactionsQueryDto,
    @Session() session: UserSession,
  ) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException();
    }
    return this.transactionsService.findAllForAdmin({
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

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
    if (this.authorizationService.isAdmin(session))
      return this.transactionsService.findOneForAdmin(id);
    if (await this.instructorContext.tryResolveInstructorId(session))
      return this.transactionsService.findOneForInstructor(id, session);
    return this.transactionsService.findOneForStudent(id, session);
  }

  @Post(':id/receipt')
  @UseInterceptors(FileInterceptor('file'))
  async uploadReceipt(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
    @Session() session: UserSession,
  ) {
    const transaction = await this.transactionsService.findOneForAdmin(id);

    if (transaction.studentId !== session.user.id) {
      throw new ForbiddenException(
        'You can only upload receipts for your own transactions',
      );
    }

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

    const isStudent = transaction.studentId === session.user.id;
    const instructorId =
      await this.instructorContext.tryResolveInstructorId(session);
    const isInstructor =
      instructorId !== null && transaction.course.teacherId === instructorId;
    const isAdmin = this.authorizationService.isAdmin(session);

    if (!isStudent && !isInstructor && !isAdmin) {
      throw new NotFoundException('Transaction not found');
    }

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

import { Global, Module } from '@nestjs/common';

import { StorageClientProvider } from './storage.config';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [StorageClientProvider, StorageService],
  exports: [StorageService],
})
export class StorageModule {}

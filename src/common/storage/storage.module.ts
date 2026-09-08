import { Global, Module } from '@nestjs/common';

import {
  StorageClientProvider,
  StorageSigningClientProvider,
} from './storage.config';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [
    StorageClientProvider,
    StorageSigningClientProvider,
    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule {}

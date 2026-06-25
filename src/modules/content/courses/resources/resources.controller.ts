import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';

import { ResourcesService } from './resources.service';

@Controller('resources')
export class ResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.resourcesService.findOneForStudent(id);
  }
}

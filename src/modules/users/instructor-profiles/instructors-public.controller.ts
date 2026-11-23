import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { OptionalAuth } from '@thallesp/nestjs-better-auth';
import { ApiTags } from '@nestjs/swagger';

import { InstructorPublicProfileService } from './instructor-public-profile.service';

@ApiTags('Instructors (public)')
@OptionalAuth()
@Controller('instructors')
export class InstructorsPublicController {
  constructor(private readonly publicProfile: InstructorPublicProfileService) {}

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const profile = await this.publicProfile.getPublicProfile(id);

    const isTeacher =
      profile.coursesCount > 0 ||
      (await this.publicProfile.hasInstructorProfile(id));
    if (!isTeacher) throw new NotFoundException('Instructor not found');

    return profile;
  }
}

import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { OptionalAuth } from '@thallesp/nestjs-better-auth';

import { InstructorPublicProfileService } from './instructor-public-profile.service';

@OptionalAuth()
@Controller('instructors')
export class InstructorsPublicController {
  constructor(private readonly publicProfile: InstructorPublicProfileService) {}

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const profile = await this.publicProfile.getPublicProfile(id);

    if (!profile.bio && profile.coursesCount === 0) {
      throw new NotFoundException('Instructor not found');
    }

    return profile;
  }
}

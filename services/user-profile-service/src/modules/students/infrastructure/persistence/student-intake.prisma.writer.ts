import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { Profile } from '../../../profiles/domain/entities/profile.entity.js';
import { writeProfile } from '../../../profiles/infrastructure/persistence/profile.prisma.repository.js';
import type { StudentProfile } from '../../domain/entities/student-profile.entity.js';
import type { IStudentIntakeWriter } from '../../application/ports/student-intake.writer.js';
import { writeStudentProfile } from './student-profile.prisma.repository.js';

@Injectable()
export class StudentIntakePrismaWriter implements IStudentIntakeWriter {
  constructor(private readonly prisma: PrismaService) {}

  async save(profile: Profile, studentProfile: StudentProfile): Promise<void> {
    await (this.prisma as any).$transaction(async (tx: unknown) => {
      await writeProfile(tx, profile);
      await writeStudentProfile(tx, studentProfile);
    });
  }
}

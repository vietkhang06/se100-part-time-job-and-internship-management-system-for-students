import { InMemoryCvRepository } from './in-memory-cv.repository';

describe('CV defaults in the M02 test adapter', () => {
  it('keeps one default when creating/updating and preserves language/degree data', async () => {
    const repo = new InMemoryCvRepository();
    const first = await repo.create({ studentProfileId: 'profile-a', title: 'First', isDefault: true,
      languages: [{ language: 'English', proficiency: 'B2' }],
      educations: [{ school: 'UIT', major: 'SE', degree: 'Bachelor', startDate: '2022-09' }] });
    const second = await repo.create({ studentProfileId: 'profile-a', title: 'Second', isDefault: true });
    expect(second.id).not.toBe(first.id);
    expect((await repo.findByStudentProfileId('profile-a')).filter(cv => cv.isDefault).map(cv => cv.id)).toEqual([second.id]);
    await repo.update(first.id, { isDefault: true });
    expect((await repo.findByStudentProfileId('profile-a')).filter(cv => cv.isDefault).map(cv => cv.id)).toEqual([first.id]);
    expect((await repo.findById(first.id))?.languages).toEqual(first.languages);
    expect((await repo.findById(first.id))?.educations[0].degree).toBe('Bachelor');
  });

  it('does not clear another student default', async () => {
    const repo = new InMemoryCvRepository();
    const other = await repo.create({ studentProfileId: 'profile-b', title: 'Other', isDefault: true });
    await repo.create({ studentProfileId: 'profile-a', title: 'First', isDefault: true });
    await repo.create({ studentProfileId: 'profile-a', title: 'Second', isDefault: true });
    expect((await repo.findById(other.id))?.isDefault).toBe(true);
  });
});

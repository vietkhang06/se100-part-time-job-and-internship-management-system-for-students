import { M04Controller } from './m04.controller';
import { EmployerCalendarQueryDto } from './m04.dto';
import { M04Workflow } from '../application/m04-workflow';
import { ApplicationMatchingProcessor } from '../infrastructure/application-matching.processor';
import { EmployerWorkspaceReadService } from '../infrastructure/employer-workspace-read.service';

describe('M04 calendar compatibility with CV and invitation revisions', () => {
  const workspace = { calendarJobs: jest.fn() };
  const workflow = { listEmployerInterviews: jest.fn() };
  const controller = new M04Controller(workflow as unknown as M04Workflow,
    {} as ApplicationMatchingProcessor, workspace as unknown as EmployerWorkspaceReadService);
  const query = (extra = {}) => Object.assign(new EmployerCalendarQueryDto(), {
    start: '2026-12-13T17:00:00Z', end: '2026-12-20T17:00:00Z', ...extra,
  });
  const event = (id: string, applicationStatus = 'INTERVIEW_SCHEDULED', scheduledAt = '2026-12-20T02:30:00Z') => ({
    application: { status: applicationStatus }, interview: { id, scheduledAt, result: null, confirmedAt: null }, changeRequest: null,
  });
  beforeEach(() => { jest.clearAllMocks(); workspace.calendarJobs.mockResolvedValue(['a', 'b']); });

  it('aggregates only authorized jobs and keeps the all-open default', async () => {
    workflow.listEmployerInterviews.mockImplementation(async (_owner, job) => [event(job)]);
    expect((await controller.calendar('employer', query())).map(x => x.interview.id)).toEqual(['a', 'b']);
    expect(workspace.calendarJobs).toHaveBeenCalledWith('employer', undefined, 'open');
    expect(workflow.listEmployerInterviews.mock.calls).toEqual([['employer', 'a'], ['employer', 'b']]);
  });
  it('does not classify a declined invitation as awaiting confirmation', async () => {
    workflow.listEmployerInterviews.mockResolvedValue([event('declined', 'WITHDRAWN')]);
    expect(await controller.calendar('employer', query({ status: 'pending' }))).toEqual([]);
    expect(await controller.calendar('employer', query({ status: 'withdrawn' }))).toHaveLength(2);
  });
  it('filters dates in Vietnam time and excludes the next week boundary', async () => {
    workflow.listEmployerInterviews.mockResolvedValue([event('sunday', undefined, '2026-12-19T18:30:00Z'), event('next-week', undefined, '2026-12-20T17:00:00Z')]);
    expect((await controller.calendar('employer', query({ from: '2026-12-20', to: '2026-12-20' }))).map(x => x.interview.id)).toEqual(['sunday', 'sunday']);
    expect(await controller.calendar('employer', query({ to: '2026-12-19' }))).toEqual([]);
  });
  it('retains separate accepted/rejected result filters', async () => {
    workflow.listEmployerInterviews.mockResolvedValue([{ ...event('accepted'), interview: { ...event('accepted').interview, result: 'ACCEPTED' } }]);
    expect(await controller.calendar('employer', query({ status: 'REJECTED' }))).toEqual([]);
    expect(await controller.calendar('employer', query({ status: 'ACCEPTED' }))).toHaveLength(2);
  });
  it('fails closed if ownership lookup fails and rejects reversed dates', async () => {
    await expect(controller.calendar('employer', query({ from: '2026-12-20', to: '2026-12-19' }))).rejects.toThrow();
    workspace.calendarJobs.mockRejectedValueOnce(new Error('Forbidden'));
    await expect(controller.calendar('other-company', query())).rejects.toThrow('Forbidden');
    expect(workflow.listEmployerInterviews).not.toHaveBeenCalled();
  });
});

import * as React from 'react';
import { Search, RotateCcw, Filter, X } from 'lucide-react';
import { JobType } from '@campusjob/contracts';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import {
  CANONICAL_CITIES,
  CANONICAL_INDUSTRIES,
  JOB_SCHEDULES,
  JOB_TYPE_MAP,
  formatSalaryChipValue,
  validateSalaryRange,
} from '@/lib/m03-labels';
import type { PublicJobFilterParams } from '@/lib/m03-api';

export interface JobFilterBarProps {
  filters: PublicJobFilterParams;
  onFilterChange: (newFilters: PublicJobFilterParams) => void;
  onReset: () => void;
  isLoading?: boolean;
  layout?: 'horizontal' | 'sidebar';
}

export function JobFilterBar({
  filters,
  onFilterChange,
  onReset,
  isLoading = false,
  layout = 'horizontal',
}: JobFilterBarProps) {
  const [localKeyword, setLocalKeyword] = React.useState(filters.keyword || '');
  const [draftType, setDraftType] = React.useState(filters.type || '');
  const [draftCity, setDraftCity] = React.useState(filters.city || '');
  const [draftIndustry, setDraftIndustry] = React.useState(filters.industry || '');
  const [draftSchedule, setDraftSchedule] = React.useState(filters.schedule || '');
  const [localSalaryMin, setLocalSalaryMin] = React.useState(
    filters.salaryMin != null ? String(filters.salaryMin) : '',
  );
  const [localSalaryMax, setLocalSalaryMax] = React.useState(
    filters.salaryMax != null ? String(filters.salaryMax) : '',
  );
  const [salaryError, setSalaryError] = React.useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const keywordInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setLocalKeyword(filters.keyword || '');
  }, [filters.keyword]);

  React.useEffect(() => {
    setDraftType(filters.type || '');
    setDraftCity(filters.city || '');
    setDraftIndustry(filters.industry || '');
    setDraftSchedule(filters.schedule || '');
  }, [filters.type, filters.city, filters.industry, filters.schedule]);

  React.useEffect(() => {
    setLocalSalaryMin(filters.salaryMin != null ? String(filters.salaryMin) : '');
    setLocalSalaryMax(filters.salaryMax != null ? String(filters.salaryMax) : '');
    setSalaryError(null);
  }, [filters.salaryMin, filters.salaryMax]);

  const hasActiveFilters = Boolean(
    filters.keyword ||
      filters.industry ||
      filters.city ||
      filters.type ||
      filters.salaryMin != null ||
      filters.salaryMax != null ||
      filters.schedule,
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onFilterChange({
      ...filters,
      keyword: localKeyword.trim() || undefined,
      page: 1,
    });
  };

  React.useEffect(() => {
    const keyword = localKeyword.trim() || undefined;
    if (keyword === filters.keyword) return;
    const timer = window.setTimeout(() => {
      onFilterChange({ ...filters, keyword, page: 1 });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [localKeyword, filters, onFilterChange]);

  const handleApplySalary = () => {
    const salaryCheck = validateSalaryRange(localSalaryMin, localSalaryMax);
    if (salaryCheck.error) {
      setSalaryError(salaryCheck.error);
      return;
    }
    setSalaryError(null);
    onFilterChange({
      ...filters,
      type: draftType || undefined,
      city: draftCity || undefined,
      industry: draftIndustry || undefined,
      schedule: draftSchedule || undefined,
      salaryMin: salaryCheck.salaryMin,
      salaryMax: salaryCheck.salaryMax,
      page: 1,
    });
  };

  const handleDraftSelect = (key: 'type' | 'city' | 'industry' | 'schedule', val: string) => {
    const setter = { type: setDraftType, city: setDraftCity, industry: setDraftIndustry, schedule: setDraftSchedule }[key];
    setter(val);
  };

  const activeChips: Array<{ key: keyof PublicJobFilterParams; label: string }> = [];
  if (filters.keyword) activeChips.push({ key: 'keyword', label: `Từ khóa: ${filters.keyword}` });
  if (filters.city) activeChips.push({ key: 'city', label: `Địa điểm: ${filters.city}` });
  if (filters.type) {
    activeChips.push({
      key: 'type',
      label: `Hình thức: ${JOB_TYPE_MAP[filters.type as JobType] || filters.type}`,
    });
  }
  if (filters.industry) activeChips.push({ key: 'industry', label: `Ngành: ${filters.industry}` });
  if (filters.schedule) activeChips.push({ key: 'schedule', label: `Lịch: ${filters.schedule}` });
  if (filters.salaryMin != null) {
    activeChips.push({ key: 'salaryMin', label: `Lương từ: ${formatSalaryChipValue(filters.salaryMin)}` });
  }
  if (filters.salaryMax != null) {
    activeChips.push({ key: 'salaryMax', label: `Lương đến: ${formatSalaryChipValue(filters.salaryMax)}` });
  }

  const handleRemoveChip = (key: keyof PublicJobFilterParams) => {
    if (activeChips.length <= 1) {
      keywordInputRef.current?.focus();
    }
    if (key === 'keyword') setLocalKeyword('');
    else if (key === 'type') setDraftType('');
    else if (key === 'city') setDraftCity('');
    else if (key === 'industry') setDraftIndustry('');
    else if (key === 'schedule') setDraftSchedule('');
    else if (key === 'salaryMin') setLocalSalaryMin('');
    else if (key === 'salaryMax') setLocalSalaryMax('');
    if (key !== 'keyword') {
      const next = { ...filters, [key]: undefined, page: 1 };
      onFilterChange(next);
    }
  };

  const filterSelectFields = (
    <div
      className={
        layout === 'sidebar'
          ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1'
          : 'pt-3 border-t border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in-50 duration-150'
      }
    >
      <Select
        label="Hình thức làm việc"
        value={draftType}
        onChange={(e) => handleDraftSelect('type', e.target.value)}
        aria-label="Hình thức làm việc"
      >
        <option value="">Tất cả hình thức</option>
        <option value={JobType.PART_TIME}>{JOB_TYPE_MAP[JobType.PART_TIME]}</option>
        <option value={JobType.INTERNSHIP}>{JOB_TYPE_MAP[JobType.INTERNSHIP]}</option>
        <option value={JobType.FULL_TIME}>{JOB_TYPE_MAP[JobType.FULL_TIME]}</option>
      </Select>

      <Select
        label="Địa điểm / Thành phố"
        value={draftCity}
        onChange={(e) => handleDraftSelect('city', e.target.value)}
        aria-label="Thành phố"
      >
        <option value="">Tất cả địa điểm</option>
        {filters.city && !CANONICAL_CITIES.includes(filters.city as (typeof CANONICAL_CITIES)[number]) && (
          <option value={filters.city}>{filters.city}</option>
        )}
        {CANONICAL_CITIES.map((cityName) => (
          <option key={cityName} value={cityName}>
            {cityName}
          </option>
        ))}
      </Select>

      <Select
        label="Ngành nghề"
        value={draftIndustry}
        onChange={(e) => handleDraftSelect('industry', e.target.value)}
        aria-label="Ngành nghề"
      >
        <option value="">Tất cả ngành nghề</option>
        {filters.industry && !CANONICAL_INDUSTRIES.includes(filters.industry as (typeof CANONICAL_INDUSTRIES)[number]) && (
          <option value={filters.industry}>{filters.industry}</option>
        )}
        {CANONICAL_INDUSTRIES.map((industryName) => (
          <option key={industryName} value={industryName}>
            {industryName}
          </option>
        ))}
      </Select>

      <Select
        label="Lịch làm việc"
        value={draftSchedule}
        onChange={(e) => handleDraftSelect('schedule', e.target.value)}
        aria-label="Lịch làm việc"
      >
        <option value="">Mọi khung giờ</option>
        {JOB_SCHEDULES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>

      <div className={layout === 'sidebar' ? 'space-y-2 sm:col-span-2 lg:col-span-1' : 'space-y-2 sm:col-span-2 lg:col-span-4'}>
        <div className="grid items-end gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
          <Input
            type="number"
            min={0}
            step={500000}
            label="Lương tối thiểu (VNĐ)"
            placeholder="VD: 3000000"
            value={localSalaryMin}
            onChange={(e) => {
              setLocalSalaryMin(e.target.value);
              setSalaryError(null);
            }}
            aria-label="Lương tối thiểu"
          />
          <Input
            type="number"
            min={0}
            step={500000}
            label="Lương tối đa (VNĐ)"
            placeholder="VD: 10000000"
            value={localSalaryMax}
            onChange={(e) => {
              setLocalSalaryMax(e.target.value);
              setSalaryError(null);
            }}
            aria-label="Lương tối đa"
          />
        </div>
        {salaryError && (
          <p className="text-xs font-medium text-destructive" role="alert">
            {salaryError}
          </p>
        )}
          {layout !== 'sidebar' && <span className="sr-only">Mức lương sẽ được áp dụng cùng các bộ lọc bên dưới.</span>}
      </div>
    </div>
  );

  return (
    <div className="bg-card border border-border rounded-xl p-4 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">Bộ lọc tìm kiếm</span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>

      {/* Keyword search */}
      <form
        onSubmit={handleSearchSubmit}
        className={layout === 'sidebar' ? 'space-y-2.5' : 'flex flex-col sm:flex-row gap-3'}
      >
        <div className="relative flex-1">
          <Input
            ref={keywordInputRef}
            placeholder="Tiêu đề hoặc mô tả công việc..."
            value={localKeyword}
            onChange={(e) => setLocalKeyword(e.target.value)}
            className="w-full"
            aria-label="Từ khóa tìm kiếm"
          />
        </div>

        <div className={layout === 'sidebar' ? 'flex items-center gap-2' : 'flex items-center gap-2'}>
          <Button
            type="submit"
            variant="primary"
            disabled={isLoading}
            className={layout === 'sidebar' ? 'hidden' : 'gap-2 shrink-0'}
          >
            <Search className="w-4 h-4" />
            <span>Tìm kiếm</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            className={layout === 'sidebar' ? 'gap-2 shrink-0 lg:hidden' : 'gap-2 shrink-0'}
            onClick={() => setShowAdvanced(!showAdvanced)}
            aria-expanded={showAdvanced}
            aria-label="Bộ lọc nâng cao"
          >
            <Filter className="w-4 h-4" />
            <span className="hidden sm:inline">Bộ lọc</span>
          </Button>
        </div>
      </form>

      <div className={layout === 'sidebar' ? (showAdvanced ? 'block pt-3 border-t border-border' : 'hidden lg:block lg:pt-3 lg:border-t lg:border-border') : (showAdvanced ? 'block' : 'hidden')}>
        {filterSelectFields}
        <Button type="button" variant="primary" disabled={isLoading} onClick={handleApplySalary} className="mt-3 w-full gap-2">
          <Filter className="size-4" aria-hidden="true" /> Áp dụng bộ lọc
        </Button>
      </div>

      {activeChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border" aria-label="Bộ lọc đang áp dụng">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => handleRemoveChip(chip.key)}
              className="inline-flex items-center gap-1 rounded-full border border-primary bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Bỏ lọc ${chip.label}`}
            >
              <span className="truncate max-w-[200px]">{chip.label}</span>
              <X className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

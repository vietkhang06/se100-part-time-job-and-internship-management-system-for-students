'use client';

import * as React from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { RoleGate } from '@/components/m05/role-gate';

const baseHeader = (
  <PageHeader
    title="Thống kê & Phân tích hệ thống"
    description="Báo cáo số liệu người dùng, tin tuyển dụng, lượt nộp hồ sơ theo thời gian (UC55)."
  />
);

export default function AdminAnalyticsPage() {
  return (
    <RoleGate roles={['ADMIN']} header={baseHeader}>
      <div className="space-y-6">
        {baseHeader}
        <Card className="p-6">
          <Alert variant="info" title="Đang chờ API Báo cáo & Phân tích (UC55)">
            Backend hiện chưa cung cấp endpoint cho báo cáo chuỗi thời gian và xuất dữ liệu UC55.
            Giao diện không sử dụng dữ liệu giả (mock data) hoặc số liệu hardcode.
          </Alert>
        </Card>
      </div>
    </RoleGate>
  );
}

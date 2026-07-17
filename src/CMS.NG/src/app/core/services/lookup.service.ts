import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env';
import { LookupItem } from '@core/models/lookup-item.model';
import { PromotionLookup } from '@core/models/featured-promo-item.model';

@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/lookups`;

  getAppUsers(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/appusers`);
  }

  getAppRoles(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/approles`);
  }

  getPublishStatuses(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/publish-statuses`);
  }

  getPartners(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/partners`);
  }

  getCourseGroups(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/course-groups`);
  }

  getCertifications(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/certifications`);
  }

  getJobCategories(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/job-categories`);
  }

  getTrainingCenters(): Observable<LookupItem[]> {
    return this.http.get<LookupItem[]>(`${this.baseUrl}/training-centers`);
  }

  getPromotions(): Observable<PromotionLookup[]> {
    return this.http.get<PromotionLookup[]>(`${this.baseUrl}/promotions`);
  }
}

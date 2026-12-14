package lk.apluskids.platform.sitecontent;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "published_site_content")
class PublishedSiteContentEntity {
  @Id @Column(name = "content_key", length = 120) private String key;
  @Column(nullable = false, columnDefinition = "TEXT") private String payload;
  @Column(name = "updated_at", nullable = false) private Instant updatedAt;
  @Version private long version;
  PublishedSiteContentEntity() { }
  PublishedSiteContentEntity(String key, String payload) { this.key = key; this.payload = payload; this.updatedAt = Instant.now(); }
  String payload() { return payload; }
  Instant updatedAt() { return updatedAt; }
  void payload(String next) { payload = next; updatedAt = Instant.now(); }
}

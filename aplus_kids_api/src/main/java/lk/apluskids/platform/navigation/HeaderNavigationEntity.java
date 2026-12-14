package lk.apluskids.platform.navigation;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "header_navigation")
public class HeaderNavigationEntity {
    @Id @Column(length = 32) String id;
    @Column(nullable = false, length = 40) String label;
    @Column(nullable = false, length = 80) String destination;
    @Column(nullable = false) boolean enabled;
    @Column(nullable = false) int displayOrder;
    @Column(nullable = false, length = 16) String navigationGroup;
    @Column(nullable = false) Instant updatedAt;
    protected HeaderNavigationEntity() {}
}

CREATE TABLE header_navigation (
    id varchar(32) PRIMARY KEY,
    label varchar(40) NOT NULL,
    destination varchar(80) NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    display_order integer NOT NULL CHECK (display_order >= 0),
    navigation_group varchar(16) NOT NULL CHECK (navigation_group IN ('main', 'actions')),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT header_navigation_destination CHECK (
        (id = 'home' AND destination = '/') OR
        (id IN ('watch', 'live') AND destination = '/watch') OR
        (id = 'kids-zone' AND destination = '/kids-zone') OR
        (id = 'market' AND destination = '/market') OR
        (id = 'info' AND destination = '/info') OR
        (id = 'search' AND destination = '/search') OR
        (id = 'profile' AND destination = '/profile')
    )
);
INSERT INTO header_navigation (id, label, destination, display_order, navigation_group) VALUES
('home', 'Home', '/', 0, 'main'),
('watch', 'Watch', '/watch', 1, 'main'),
('kids-zone', 'Kids Zone', '/kids-zone', 2, 'main'),
('market', 'Market', '/market', 3, 'main'),
('info', 'Info', '/info', 4, 'main'),
('search', 'Search', '/search', 5, 'actions'),
('live', 'Live', '/watch', 6, 'actions'),
('profile', 'Login / Sign up', '/profile', 7, 'actions');

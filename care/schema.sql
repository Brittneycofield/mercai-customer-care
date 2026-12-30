CREATE TABLE `records` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`owner` text NOT NULL,
	`seller` text DEFAULT '' NOT NULL,
	`status` text NOT NULL,
	`data` text NOT NULL,
	`source` text,
	`stock` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL,
	CONSTRAINT "nonnegative" CHECK("records"."stock">=0)
);


CREATE INDEX `bykind` ON `records` (`kind`,`status`,`created`);

CREATE INDEX `byuser` ON `records` (`owner`,`kind`);

CREATE INDEX `byseller` ON `records` (`seller`,`kind`);

CREATE UNIQUE INDEX `dedup` ON `records` (`owner`,`source`);
CREATE TABLE `care` (
	`tenant` text NOT NULL,
	`kind` text NOT NULL,
	`uid` text NOT NULL,
	`owner` text NOT NULL,
	`status` text NOT NULL,
	`body` text NOT NULL,
	`rev` integer DEFAULT 1 NOT NULL,
	`updated` integer NOT NULL
);


CREATE UNIQUE INDEX `care_key` ON `care` (`tenant`,`kind`,`uid`);

CREATE INDEX `care_queue` ON `care` (`tenant`,`kind`,`updated`);

CREATE INDEX `care_person` ON `care` (`tenant`,`kind`,`owner`,`updated`);

CREATE INDEX `care_membership` ON `care` (`kind`,`owner`);
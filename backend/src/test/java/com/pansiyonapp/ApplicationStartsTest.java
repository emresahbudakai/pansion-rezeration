package com.pansiyonapp;

import static org.assertj.core.api.Assertions.assertThat;

import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class ApplicationStartsTest extends IntegrationTest {

    @Test
    void contextLoadsAndFlywayRan(@Autowired DataSource ds) throws Exception {
        try (var c = ds.getConnection(); var rs = c.createStatement()
                .executeQuery("select count(*) from flyway_schema_history")) {
            rs.next();
            assertThat(rs.getInt(1)).isGreaterThanOrEqualTo(1);
        }
    }
}

package com.pansiyonapp.guest;

import java.time.Instant;
import java.util.UUID;

import com.pansiyonapp.common.TextFold;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "guest")
public class Guest {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "pension_id", nullable = false)
    private UUID pensionId;

    @Column(nullable = false)
    private String name;

    /** Turkish-folded {@link #name}; only ever set together with it. */
    @Column(name = "name_search", nullable = false)
    private String nameSearch;

    @Column(name = "phone_e164")
    private String phoneE164;

    private String note;

    @Column(name = "anonymized_at")
    private Instant anonymizedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Guest() {
    }

    public UUID getId() {
        return id;
    }

    public UUID getPensionId() {
        return pensionId;
    }

    public String getName() {
        return name;
    }

    public String getNameSearch() {
        return nameSearch;
    }

    public String getPhoneE164() {
        return phoneE164;
    }

    public String getNote() {
        return note;
    }

    public Instant getAnonymizedAt() {
        return anonymizedAt;
    }

    public void setName(String name) {
        this.name = name;
        this.nameSearch = TextFold.fold(name);
    }

    public void setPhoneE164(String phoneE164) {
        this.phoneE164 = phoneE164;
    }

    public void setNote(String note) {
        this.note = note;
    }
}

using AuthService.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AuthService.Infrastructure.Persistence.Configurations;

public sealed class UserConsentConfiguration : IEntityTypeConfiguration<UserConsent>
{
    public void Configure(EntityTypeBuilder<UserConsent> builder)
    {
        builder.ToTable("user_consents");

        builder.HasKey(c => c.Id);
        builder.Property(c => c.Id).HasColumnName("id");
        builder.Property(c => c.UserId).HasColumnName("user_id");

        builder.Property(c => c.Kind)
            .HasColumnName("kind")
            .HasMaxLength(16)
            .IsRequired();

        builder.Property(c => c.Version)
            .HasColumnName("version")
            .HasMaxLength(UserConsent.MaxVersionLength)
            .IsRequired();

        builder.Property(c => c.AcceptedAt).HasColumnName("accepted_at");

        builder.Property(c => c.ClientType)
            .HasColumnName("client_type")
            .HasMaxLength(16)
            .IsRequired();

        builder.Property(c => c.CreatedAt).HasColumnName("created_at");
        builder.Property(c => c.UpdatedAt).HasColumnName("updated_at");

        builder.HasIndex(c => new { c.UserId, c.Kind })
            .HasDatabaseName("ix_user_consents_user_kind");
    }
}

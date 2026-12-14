import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { StateChampionsSection } from "@/components/StateChampionsSection";
import { TournamentInfo } from "@/components/TournamentInfo";
import { SponsorsCarousel } from "@/components/SponsorsCarousel";
import { Categories } from "@/components/Categories";
import { NewsSection } from "@/components/NewsSection";
import { HomeMedia } from "@/components/HomeMedia";
import { VideoFeedSection } from "@/components/VideoFeedSection";
import { Footer } from "@/components/Footer";
import { FloatingWhatsApp } from "@/components/FloatingWhatsApp";
import { showHomeRegistrationContent } from "@/lib/homeRegistration";

const Index = () => {
  return (
    <div className="min-h-screen">
      <Navbar />
      <Hero />
      <NewsSection />
      <HomeMedia />
      <TournamentInfo />
      <StateChampionsSection />
      {showHomeRegistrationContent && <Categories />}
      <SponsorsCarousel />
      <VideoFeedSection />
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
};

export default Index;
